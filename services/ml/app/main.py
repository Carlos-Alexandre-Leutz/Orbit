"""Orbit's machine learning service: demand forecast and delivery-time estimate.

It sits on the internal network only (ADR-002): the store API calls it, a browser never
does. Every answer carries the version of the model that gave it and says that the data
behind it is simulated."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import date, timedelta

import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, field_validator

from . import delivery, forecast, risk
from .features import MIN_HISTORY
from .registry import ModelStore, Stored
from .synthetic import STATE_DISTANCE_KM
from .training import train_all

log = logging.getLogger("orbit.ml")
MAX_HISTORY = 400
MAX_HORIZON = 28


def load_models(store: ModelStore) -> dict[str, Stored]:
    """The latest saved version of each model; one that is missing is trained now."""
    models = {
        name: store.latest(name) for name in ("demand_forecast", "delivery_time", "delay_risk")
    }
    if any(m is None for m in models.values()):
        log.info("no saved model found: training on the simulated data")
        for stored in train_all(store):
            models[stored.name] = stored
    return {name: m for name, m in models.items() if m is not None}


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.models = load_models(ModelStore())
    yield
    app.state.models = {}


app = FastAPI(title="Orbit ML service", lifespan=lifespan)


def _stored(name: str) -> Stored:
    models = getattr(app.state, "models", None)
    if not models or name not in models:
        raise HTTPException(status_code=503, detail="The model is not loaded yet")
    return models[name]


def _describe(stored: Stored) -> dict:
    meta = stored.metadata
    return {
        "name": stored.name,
        "version": stored.version,
        "trained_at": meta["trained_at"],
        "algorithm": meta.get("algorithm"),
        "metrics": meta.get("metrics"),
        "best_baseline": meta.get("best_baseline"),
        "beats_baseline": meta.get("beats_baseline"),
        "data_hash": meta.get("data_hash"),
        "simulated": True,
    }


@app.get("/health")
def health():
    models = getattr(app.state, "models", {}) or {}
    return {
        "status": "ok",
        "service": "ml",
        "models": {name: m.version for name, m in models.items()},
    }


@app.get("/models")
def models():
    return [_describe(m) for m in (getattr(app.state, "models", {}) or {}).values()]


class ForecastRequest(BaseModel):
    history: list[float] = Field(
        description=f"Daily units sold, oldest first, ending on `last_date` ({MIN_HISTORY}+ days)",
        min_length=MIN_HISTORY,
        max_length=MAX_HISTORY,
    )
    last_date: date = Field(description="The date of the last value in `history`")
    horizon: int = Field(default=7, ge=1, le=MAX_HORIZON)
    promo: list[float] | None = Field(default=None, description="1 on a planned promotion day")
    discount_pct: list[float] | None = Field(default=None, description="0 to 100, per day")

    @field_validator("history")
    @classmethod
    def _non_negative(cls, values: list[float]) -> list[float]:
        if any(v < 0 or v != v for v in values):
            raise ValueError("units must be numbers of zero or more")
        return values


@app.post("/forecast")
def forecast_endpoint(request: ForecastRequest):
    for name in ("promo", "discount_pct"):
        values = getattr(request, name)
        if values is not None and len(values) != request.horizon:
            raise HTTPException(
                422, f"`{name}` needs one value for each of the {request.horizon} days"
            )
    stored = _stored("demand_forecast")
    start = pd.Timestamp(request.last_date)
    units = forecast.forecast(
        stored.model,
        request.history,
        start,
        request.horizon,
        promo=request.promo,
        discount_pct=request.discount_pct,
        origin=pd.Timestamp(stored.metadata["origin"]),
    )
    return {
        "forecast": [
            {"date": (request.last_date + timedelta(days=i + 1)).isoformat(), "units": round(u, 2)}
            for i, u in enumerate(units)
        ],
        "model": {"name": stored.name, "version": stored.version},
        "simulated": True,
    }


class DeliveryRequest(BaseModel):
    state: str | None = Field(default=None, description="Two-letter destination state")
    distance_km: float | None = Field(default=None, gt=0, le=10000)
    weight_kg: float = Field(default=1.0, gt=0, le=1000)
    weekday: int = Field(ge=0, le=6, description="Day of the week the parcel leaves, Monday is 0")
    month: int = Field(ge=1, le=12)
    express: bool = False
    handling_days: int = Field(
        default=0, ge=0, le=60, description="The store's own days before dispatch"
    )


@app.post("/delivery/estimate")
def delivery_endpoint(request: DeliveryRequest):
    distance = request.distance_km
    if distance is None:
        if request.state is None:
            raise HTTPException(422, "Give a `state` or a `distance_km`")
        distance = STATE_DISTANCE_KM.get(request.state.upper())
        if distance is None:
            raise HTTPException(422, f"No distance known for the state {request.state!r}")
    stored = _stored("delivery_time")
    result = delivery.estimate(
        stored.model, distance, request.weight_kg, request.weekday, request.month, request.express
    )
    usual, upper = result["transit_days"], result["transit_days_upper"]
    return {
        "transit_days": round(usual, 2),
        "transit_days_upper": round(upper, 2),
        "total_days": round(usual + request.handling_days, 2),
        "total_days_upper": round(upper + request.handling_days, 2),
        "model": {"name": stored.name, "version": stored.version},
        "simulated": True,
    }


class RiskRequest(BaseModel):
    state: str | None = Field(default=None, description="Two-letter destination state")
    distance_km: float | None = Field(default=None, gt=0, le=10000)
    weight_kg: float = Field(default=1.0, gt=0, le=1000)
    weekday: int = Field(ge=0, le=6, description="Day of the week the parcel leaves, Monday is 0")
    month: int = Field(ge=1, le=12)
    express: bool = False
    promised_days: int = Field(ge=1, le=60, description="Transit days the store promised")


@app.post("/delivery/risk")
def risk_endpoint(request: RiskRequest):
    distance = request.distance_km
    if distance is None:
        if request.state is None:
            raise HTTPException(422, "Give a `state` or a `distance_km`")
        distance = STATE_DISTANCE_KM.get(request.state.upper())
        if distance is None:
            raise HTTPException(422, f"No distance known for the state {request.state!r}")
    stored = _stored("delay_risk")
    order = pd.DataFrame(
        [
            {
                "distance_km": distance,
                "weight_kg": request.weight_kg,
                "express": int(request.express),
                "weekday": request.weekday,
                "month": request.month,
                "promised_days": request.promised_days,
            }
        ]
    )
    probability = float(risk.risk(stored.model, order)[0])
    return {
        "late_probability": round(probability, 3),
        "flagged": probability >= risk.THRESHOLD,
        "threshold": risk.THRESHOLD,
        "model": {"name": stored.name, "version": stored.version},
        "simulated": True,
    }
