"""Demand forecast: a linear regression on log units, judged against simple baselines.

The model predicts the units a product sells on a day from its own recent sales and the
calendar. It works on `log1p(units)`, so the effects that multiply in real sales (weekday,
promotion, season) add up and a linear model can use them. Days with a stockout are left out of
training and of every score: the product could not sell, so the number says nothing about
demand.

Everything is judged against baselines that need no learning (yesterday, the same day last week,
the average of the last 7 days). A model that does not beat them is not worth shipping, and the
report says so."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import TimeSeriesSplit

from .features import FEATURES, MIN_HISTORY, build_dataset, calendar_features

BASELINES = {
    "naive (yesterday)": lambda d: np.expm1(d["log_lag_1"]),
    "seasonal naive (same day last week)": lambda d: np.expm1(d["log_lag_7"]),
    "moving average (7 days)": lambda d: np.expm1(d["log_ma_7"]),
}


def metrics(actual: np.ndarray, predicted: np.ndarray) -> dict[str, float]:
    """MAE, RMSE and MAPE. MAPE counts only days with sales: it divides by the actual."""
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    error = predicted - actual
    sold = actual > 0
    return {
        "mae": float(np.mean(np.abs(error))),
        "rmse": float(np.sqrt(np.mean(error**2))),
        "mape": float(np.mean(np.abs(error[sold]) / actual[sold]) * 100)
        if sold.any()
        else float("nan"),
    }


def usable(dataset: pd.DataFrame) -> pd.DataFrame:
    """Rows a model may learn from or be scored on: days the product could sell."""
    return dataset[dataset["stockout"] == 0].reset_index(drop=True)


def split_by_time(
    dataset: pd.DataFrame, test_share: float = 0.25
) -> tuple[pd.DataFrame, pd.DataFrame, pd.Timestamp]:
    """The last `test_share` of the calendar is the test, for every product at once."""
    dates = np.sort(dataset["date"].unique())
    cutoff = pd.Timestamp(dates[int(len(dates) * (1 - test_share))])
    return dataset[dataset["date"] < cutoff], dataset[dataset["date"] >= cutoff], cutoff


def fit(train: pd.DataFrame) -> LinearRegression:
    model = LinearRegression()
    model.fit(train[FEATURES], train["target"])
    return model


def predict_units(model: LinearRegression, frame: pd.DataFrame) -> np.ndarray:
    return np.clip(np.expm1(model.predict(frame[FEATURES])), 0, None)


@dataclass
class Report:
    cutoff: pd.Timestamp
    train_rows: int
    test_rows: int
    holdout: dict[str, dict[str, float]]  # name -> MAE/RMSE/MAPE, "model" and every baseline
    folds: list[dict[str, float]]  # per fold of the time-series cross-validation
    model: LinearRegression

    @property
    def best_baseline(self) -> str:
        return min((n for n in self.holdout if n != "model"), key=lambda n: self.holdout[n]["mae"])

    @property
    def beats_baseline(self) -> bool:
        return self.holdout["model"]["mae"] < self.holdout[self.best_baseline]["mae"]


def evaluate(sales: pd.DataFrame, test_share: float = 0.25, folds: int = 5) -> Report:
    """Trains on the past, scores on the future, and repeats with expanding windows."""
    data = usable(build_dataset(sales))
    train, test, cutoff = split_by_time(data, test_share)
    model = fit(train)
    holdout = {"model": metrics(test["units"], predict_units(model, test))}
    for name, baseline in BASELINES.items():
        holdout[name] = metrics(test["units"], baseline(test))

    # Time-series cross-validation: each fold trains on everything before it and tests on the

    # next stretch.
    dates = np.sort(data["date"].unique())
    results = []
    for fold_train, fold_test in TimeSeriesSplit(n_splits=folds).split(dates):
        in_train = data["date"].isin(dates[fold_train])
        in_test = data["date"].isin(dates[fold_test])
        fold_model = fit(data[in_train])
        part = data[in_test]
        model_mae = metrics(part["units"], predict_units(fold_model, part))["mae"]
        best = min(metrics(part["units"], b(part))["mae"] for b in BASELINES.values())
        results.append({"model_mae": model_mae, "best_baseline_mae": best})
    return Report(cutoff, len(train), len(test), holdout, results, model)


def forecast(
    model: LinearRegression,
    history: list[float],
    last_date: pd.Timestamp,
    horizon: int,
    promo: list[float] | None = None,
    discount_pct: list[float] | None = None,
    origin: pd.Timestamp | None = None,
) -> list[float]:
    """The next `horizon` days, one at a time: each prediction becomes a lag of the next day.

    `history` is the daily units up to `last_date` (at least `MIN_HISTORY` days). Errors grow
    with the horizon, because later days lean on earlier predictions."""
    if len(history) < MIN_HISTORY:
        raise ValueError(f"need at least {MIN_HISTORY} days of history")
    origin = origin if origin is not None else last_date - pd.Timedelta(days=len(history) - 1)
    series = [float(x) for x in history]
    out: list[float] = []
    for step in range(1, horizon + 1):
        day = last_date + pd.Timedelta(days=step)
        row = calendar_features(pd.DatetimeIndex([day])).iloc[0].to_dict()
        recent = np.array(series)
        for lag in (1, 7, 14):
            row[f"log_lag_{lag}"] = float(np.log1p(recent[-lag]))
        row["log_ma_7"] = float(np.log1p(recent[-7:].mean()))
        row["log_ma_28"] = float(np.log1p(recent[-28:].mean()))
        row["promo"] = float(promo[step - 1]) if promo else 0.0
        row["discount"] = float(discount_pct[step - 1]) / 100 if discount_pct else 0.0
        row["trend"] = (day - origin).days / 365.25
        value = float(max(0.0, np.expm1(model.predict(pd.DataFrame([row])[FEATURES])[0])))
        series.append(value)
        out.append(value)
    return out
