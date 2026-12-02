"""Delay risk: the chance that a parcel arrives later than the store promised.

A logistic regression on what is known when the order is placed: the distance, the weight,
express, a Friday dispatch, the end-of-year rush and the days the store promised. It gives
a probability, and a probability is only worth something if it is calibrated (a parcel
given 30% should be late about 3 times in 10), so the report shows the ROC-AUC, precision
and recall at a threshold, and a calibration table.

Judged against a baseline that needs no learning: the share of late parcels in the past,
for everyone. Stockout risk, the other model this PBI lists, is marked [cut] in the
backlog and is not built."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    brier_score_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .delivery import split_by_time

FEATURES = [
    "distance_km",
    "log_distance",
    "weight_kg",
    "express",
    "friday",
    "rush",
    "promised_days",
]
TARGET = "late"
THRESHOLD = 0.4  # a parcel at or above this risk is flagged


def build_features(orders: pd.DataFrame) -> pd.DataFrame:
    frame = pd.DataFrame(index=orders.index)
    frame["distance_km"] = orders["distance_km"].astype(float)
    frame["log_distance"] = np.log1p(frame["distance_km"])
    frame["weight_kg"] = orders["weight_kg"].astype(float)
    frame["express"] = orders["express"].astype(float)
    frame["friday"] = (orders["weekday"] >= 4).astype(float)
    frame["rush"] = orders["month"].isin([11, 12]).astype(float)
    frame["promised_days"] = orders["promised_days"].astype(float)
    return frame[FEATURES]


def fit(train: pd.DataFrame):
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    return model.fit(build_features(train), train[TARGET])


def risk(model, orders: pd.DataFrame) -> np.ndarray:
    """The probability, from 0 to 1, that each order arrives late."""
    return model.predict_proba(build_features(orders))[:, 1]


def scores(actual: np.ndarray, probability: np.ndarray, threshold: float = THRESHOLD) -> dict:
    flagged = probability >= threshold
    both = len(np.unique(actual)) == 2
    return {
        "roc_auc": float(roc_auc_score(actual, probability)) if both else float("nan"),
        "precision": float(precision_score(actual, flagged, zero_division=0)),
        "recall": float(recall_score(actual, flagged, zero_division=0)),
        "brier": float(brier_score_loss(actual, probability)),
        "flagged_share": float(flagged.mean()),
    }


def calibration(actual: np.ndarray, probability: np.ndarray, bins: int = 5) -> list[dict]:
    """Per band of predicted risk: the parcels, the risk predicted and how many were late."""
    edges = np.linspace(0, 1, bins + 1)
    band = np.clip(np.digitize(probability, edges[1:-1]), 0, bins - 1)
    rows = []
    for b in range(bins):
        inside = band == b
        if inside.any():
            rows.append(
                {
                    "from": float(edges[b]),
                    "to": float(edges[b + 1]),
                    "parcels": int(inside.sum()),
                    "predicted": float(probability[inside].mean()),
                    "observed": float(actual[inside].mean()),
                }
            )
    return rows


@dataclass
class Report:
    cutoff: pd.Timestamp
    train_rows: int
    test_rows: int
    model_scores: dict
    baseline_scores: dict
    calibration: list[dict]
    calibration_gap: float  # mean |predicted - observed| over the bands, weighted by parcels
    model: object

    @property
    def beats_baseline(self) -> bool:
        return self.model_scores["brier"] < self.baseline_scores["brier"]


def evaluate(orders: pd.DataFrame, test_share: float = 0.25) -> Report:
    train, test, cutoff = split_by_time(orders, test_share)
    model = fit(train)
    actual = test[TARGET].to_numpy()
    probability = risk(model, test)
    baseline = np.full(len(test), train[TARGET].mean())
    bands = calibration(actual, probability)
    total = sum(b["parcels"] for b in bands)
    gap = sum(abs(b["predicted"] - b["observed"]) * b["parcels"] for b in bands) / total
    return Report(
        cutoff,
        len(train),
        len(test),
        scores(actual, probability),
        scores(actual, baseline),
        bands,
        float(gap),
        model,
    )


def calibration_curve_points(actual: np.ndarray, probability: np.ndarray, bins: int = 5):
    """The same curve scikit-learn draws, kept for the notebook."""
    return calibration_curve(actual, probability, n_bins=bins, strategy="uniform")
