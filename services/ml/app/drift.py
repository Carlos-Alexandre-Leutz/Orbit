"""Drift monitoring: has the data the model sees now moved away from the data it learned
from?

For each feature the Population Stability Index (PSI) compares the share of values that
fall in each band of the training data with the share in recent data. By convention a PSI
under 0.1 is stable, from 0.1 to 0.25 is a moderate shift worth a look, and above 0.25 is
a significant shift: the model may no longer fit.

Drift is a warning, not proof: a feature can move and the model still work, or work worse
with no feature moving. It is a cheap check that catches the case where the world changed
under the model."""

from __future__ import annotations

import numpy as np
import pandas as pd

STABLE = 0.1
SIGNIFICANT = 0.25
_EPS = 1e-4


def psi(reference: np.ndarray, recent: np.ndarray, bins: int = 10) -> float:
    """PSI of one feature. The bands are the quantiles of the reference data."""
    reference = np.asarray(reference, dtype=float)
    recent = np.asarray(recent, dtype=float)
    edges = np.unique(np.quantile(reference, np.linspace(0, 1, bins + 1)))
    if len(edges) < 3:  # a (nearly) constant feature: compare the shares of its values
        values = np.unique(np.concatenate([reference, recent]))
        ref = np.array([(reference == v).mean() for v in values])
        new = np.array([(recent == v).mean() for v in values])
    else:
        inner = edges[1:-1]
        ref = np.bincount(np.digitize(reference, inner), minlength=len(edges) - 1) / len(reference)
        new = np.bincount(np.digitize(recent, inner), minlength=len(edges) - 1) / len(recent)
    ref, new = np.clip(ref, _EPS, None), np.clip(new, _EPS, None)
    return float(np.sum((new - ref) * np.log(new / ref)))


def status(value: float) -> str:
    return "stable" if value < STABLE else "moderate" if value < SIGNIFICANT else "significant"


def drift_report(
    reference: pd.DataFrame, recent: pd.DataFrame, features: list[str]
) -> dict[str, dict[str, float | str]]:
    """PSI and its reading for each feature."""
    out = {}
    for feature in features:
        value = psi(reference[feature].to_numpy(), recent[feature].to_numpy())
        out[feature] = {"psi": value, "status": status(value)}
    return out
