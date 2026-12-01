"""Trains the models on the simulated data and saves them, with how they scored.

The command line is `python -m app.train`."""

from __future__ import annotations

from . import delivery, forecast
from .registry import ModelStore, Stored
from .synthetic import DATA_VERSION, data_hash, generate_deliveries, generate_sales


def _scores(report) -> dict:
    return {
        "metrics": report.holdout["model"],
        "best_baseline": report.best_baseline,
        "baseline_metrics": report.holdout[report.best_baseline],
        "beats_baseline": bool(report.beats_baseline),
        "train_rows": report.train_rows,
        "test_rows": report.test_rows,
        "cutoff": str(report.cutoff.date()),
    }


def train_demand(store: ModelStore, days: int = 730, products: int = 8, seed: int = 7) -> Stored:
    sales = generate_sales(days=days, products=products, seed=seed)
    report = forecast.evaluate(sales)
    # The model that is served learns from the whole history, not only the training part.
    data = forecast.usable(forecast.build_dataset(sales))
    metadata = {
        "task": "demand_forecast",
        "algorithm": "LinearRegression on log1p(units)",
        "data": {"kind": "sales", "seed": seed, "version": DATA_VERSION, "rows": len(sales)},
        "data_hash": data_hash(sales),
        "origin": str(sales["date"].min().date()),
        **_scores(report),
    }
    return store.save("demand_forecast", forecast.fit(data), metadata)


def train_delivery(store: ModelStore, orders: int = 6000, seed: int = 11) -> Stored:
    data = generate_deliveries(orders=orders, seed=seed)
    report = delivery.evaluate(data)
    metadata = {
        "task": "delivery_time",
        "algorithm": "LinearRegression on distance, weight, express, friday, rush",
        "data": {"kind": "deliveries", "seed": seed, "version": DATA_VERSION, "rows": len(data)},
        "data_hash": data_hash(data),
        "upper_coverage": report.upper_coverage,
        **_scores(report),
    }
    return store.save("delivery_time", delivery.fit(data), metadata)


def train_all(store: ModelStore) -> list[Stored]:
    return [train_demand(store), train_delivery(store)]
