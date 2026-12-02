"""Delivery time: how many days a parcel spends in transit, from where it goes and what it
carries.

A linear regression on the order's own facts (distance, weight, express, a Friday
dispatch, the end-of-year rush), judged against baselines that need no learning: the same
number for everyone, the average of the destination state, and the promise the store makes
today. The store's own days of handling come on top of the transit, so the estimate a
customer sees is `handling_days + transit`."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

FEATURES = ["distance_km", "log_distance", "weight_kg", "express", "friday", "rush"]
TARGET = "transit_days"
INTERVAL = 0.8  # share of parcels the "up to" estimate covers


def build_features(orders: pd.DataFrame) -> pd.DataFrame:
    """The model's inputs, all known when the order is placed (never `transit_days`)."""
    frame = pd.DataFrame(index=orders.index)
    frame["distance_km"] = orders["distance_km"].astype(float)
    frame["log_distance"] = np.log1p(frame["distance_km"])
    frame["weight_kg"] = orders["weight_kg"].astype(float)
    frame["express"] = orders["express"].astype(float)
    frame["friday"] = (orders["weekday"] >= 4).astype(float)
    frame["rush"] = orders["month"].isin([11, 12]).astype(float)
    return frame[FEATURES]


def split_by_time(
    orders: pd.DataFrame, test_share: float = 0.25
) -> tuple[pd.DataFrame, pd.DataFrame, pd.Timestamp]:
    """The most recent orders are the test."""
    ordered = orders.sort_values("order_date").reset_index(drop=True)
    cutoff = ordered["order_date"].iloc[int(len(ordered) * (1 - test_share))]
    return ordered[ordered["order_date"] < cutoff], ordered[ordered["order_date"] >= cutoff], cutoff


def metrics(actual: np.ndarray, predicted: np.ndarray) -> dict[str, float]:
    """MAE and RMSE in days, the bias (positive = the estimate is too long), and the share of
    parcels whose estimate is off by at most one day."""
    actual = np.asarray(actual, dtype=float)
    error = np.asarray(predicted, dtype=float) - actual
    return {
        "mae": float(np.mean(np.abs(error))),
        "rmse": float(np.sqrt(np.mean(error**2))),
        "bias": float(np.mean(error)),
        "within_1_day": float(np.mean(np.abs(error) <= 1)),
    }


@dataclass
class DeliveryModel:
    """The regression and the spread of its mistakes: "usually X days, up to Y"."""

    regression: LinearRegression
    upper_margin: float  # days added to the estimate to cover `INTERVAL` of the training parcels

    def predict(self, orders: pd.DataFrame) -> np.ndarray:
        return np.clip(self.regression.predict(build_features(orders)), 1, None)

    def upper(self, orders: pd.DataFrame) -> np.ndarray:
        return self.predict(orders) + self.upper_margin


def fit(train: pd.DataFrame) -> DeliveryModel:
    regression = LinearRegression().fit(build_features(train), train[TARGET])
    # The margin that covers 80% of the parcels, from the residuals on the training
    # orders.
    residual = train[TARGET] - np.clip(regression.predict(build_features(train)), 1, None)
    return DeliveryModel(regression, float(max(0.0, np.quantile(residual, INTERVAL))))


@dataclass
class Report:
    cutoff: pd.Timestamp
    train_rows: int
    test_rows: int
    holdout: dict[str, dict[str, float]]
    upper_coverage: float  # share of test parcels at or under the "up to" estimate
    model: DeliveryModel

    @property
    def best_baseline(self) -> str:
        return min((n for n in self.holdout if n != "model"), key=lambda n: self.holdout[n]["mae"])

    @property
    def beats_baseline(self) -> bool:
        return self.holdout["model"]["mae"] < self.holdout[self.best_baseline]["mae"]


def evaluate(orders: pd.DataFrame, test_share: float = 0.25) -> Report:
    train, test, cutoff = split_by_time(orders, test_share)
    model = fit(train)
    by_state = train.groupby("state")[TARGET].mean()
    baselines = {
        "same for everyone (training mean)": np.full(len(test), train[TARGET].mean()),
        "state average": test["state"].map(by_state).fillna(train[TARGET].mean()).to_numpy(),
        # What the store quotes today, with no learning at all.
        "the store's promise": test["promised_days"].to_numpy(dtype=float),
    }
    holdout = {"model": metrics(test[TARGET], model.predict(test))}
    for name, predicted in baselines.items():
        holdout[name] = metrics(test[TARGET], predicted)
    coverage = float(np.mean(test[TARGET].to_numpy() <= model.upper(test)))
    return Report(cutoff, len(train), len(test), holdout, coverage, model)


def estimate(
    model: DeliveryModel,
    distance_km: float,
    weight_kg: float,
    weekday: int,
    month: int,
    express: bool = False,
) -> dict[str, float]:
    """Days in transit for one order: the usual number and the one that covers 80% of parcels."""
    order = pd.DataFrame(
        [
            {
                "distance_km": distance_km,
                "weight_kg": weight_kg,
                "express": int(express),
                "weekday": weekday,
                "month": month,
            }
        ]
    )
    return {
        "transit_days": float(model.predict(order)[0]),
        "transit_days_upper": float(model.upper(order)[0]),
    }
