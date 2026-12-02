"""Features for the demand forecast.

One row per product and day. Every feature of a day is known the evening before: the sales of
earlier days (lags and moving averages that stop at the day before), the calendar, and the
promotion, which a store plans ahead. Nothing in a row is taken from the day being predicted or
from after it, and `tests/test_forecast.py` proves it by changing the future and checking that
the features do not move."""

from __future__ import annotations

import numpy as np
import pandas as pd

CALENDAR = [f"dow_{d}" for d in range(1, 7)]  # Monday is the reference day
FEATURES = [
    "log_lag_1",
    "log_lag_7",
    "log_lag_14",
    "log_ma_7",
    "log_ma_28",
    "promo",
    "discount",
    "rush",
    "annual_sin",
    "annual_cos",
    "trend",
    *CALENDAR,
]
MIN_HISTORY = 28  # days of past sales needed before the first forecast


def calendar_features(dates: pd.Series | pd.DatetimeIndex) -> pd.DataFrame:
    """What the calendar says about each date: weekday, year position, the end-of-year rush."""
    idx = pd.DatetimeIndex(dates)
    frame = pd.DataFrame(index=range(len(idx)))
    for d in range(1, 7):
        frame[f"dow_{d}"] = (idx.day_of_week == d).astype(float)
    angle = 2 * np.pi * idx.day_of_year.to_numpy() / 365.25
    frame["annual_sin"] = np.sin(angle)
    frame["annual_cos"] = np.cos(angle)
    frame["rush"] = (((idx.month == 11) & (idx.day >= 15)) | (idx.month == 12)).astype(float)
    return frame


def product_features(series: pd.DataFrame, origin: pd.Timestamp | None = None) -> pd.DataFrame:
    """Features and target for one product, from its daily rows (`date`, `units`, `promo`,
    `discount_pct`).

        `origin` is the date the trend counts from, so every product of one training run shares the
        scale. The first `MIN_HISTORY` days have no features and are dropped."""
    series = series.sort_values("date").reset_index(drop=True)
    units = series["units"].astype(float)
    origin = origin if origin is not None else series["date"].iloc[0]
    out = calendar_features(series["date"])
    for lag in (1, 7, 14):
        out[f"log_lag_{lag}"] = np.log1p(units.shift(lag))
    # The moving averages end at the day before: shift first, then roll.
    past = units.shift(1)
    out["log_ma_7"] = np.log1p(past.rolling(7).mean())
    out["log_ma_28"] = np.log1p(past.rolling(28).mean())
    out["promo"] = series["promo"].astype(float)
    out["discount"] = series["discount_pct"].astype(float) / 100
    out["trend"] = (series["date"] - origin).dt.days / 365.25
    out.insert(0, "date", series["date"])
    out.insert(1, "units", units)
    out["target"] = np.log1p(units)
    return out.iloc[MIN_HISTORY:].reset_index(drop=True)


def build_dataset(sales: pd.DataFrame) -> pd.DataFrame:
    """Features for every product, with `product_id` and `stockout` kept for filtering."""
    origin = sales["date"].min()
    frames = []
    for product_id, series in sales.groupby("product_id", sort=True):
        frame = product_features(series, origin)
        stockout = series.sort_values("date")["stockout"].to_numpy()[MIN_HISTORY:]
        frame.insert(1, "product_id", product_id)
        frame["stockout"] = stockout
        frames.append(frame)
    return pd.concat(frames, ignore_index=True)
