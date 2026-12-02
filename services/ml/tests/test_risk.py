import numpy as np
import pytest
from app.risk import (
    FEATURES,
    TARGET,
    build_features,
    calibration,
    evaluate,
    fit,
    risk,
    scores,
)
from app.synthetic import check_no_formula, generate_deliveries


@pytest.fixture(scope="module")
def orders():
    return generate_deliveries(orders=6000, seed=41)


@pytest.fixture(scope="module")
def report(orders):
    return evaluate(orders)


def test_features_do_not_hold_the_outcome(orders):
    assert TARGET not in FEATURES and "transit_days" not in FEATURES
    assert not build_features(orders).isna().any().any()


def test_the_outcome_is_not_a_formula_of_the_features(orders):
    import pandas as pd

    frame = pd.concat([build_features(orders), orders[["transit_days"]]], axis=1)
    frame["late"] = orders["late"].astype(float)
    assert check_no_formula(frame, "late", FEATURES).ok


def test_probabilities_are_between_zero_and_one(orders, report):
    probability = risk(report.model, orders.head(200))
    assert ((probability >= 0) & (probability <= 1)).all()


def test_scores_on_a_small_case():
    actual = np.array([0, 0, 1, 1])
    probability = np.array([0.1, 0.5, 0.45, 0.9])
    result = scores(actual, probability, threshold=0.4)
    assert result["roc_auc"] == pytest.approx(0.75)
    assert result["precision"] == pytest.approx(2 / 3)
    assert result["recall"] == pytest.approx(1.0)
    assert result["flagged_share"] == pytest.approx(0.75)


def test_the_model_ranks_late_parcels_above_the_baseline(report):
    assert report.model_scores["roc_auc"] > 0.6
    # The baseline gives everyone the same number, so it cannot rank: AUC 0.5.
    assert report.baseline_scores["roc_auc"] == pytest.approx(0.5)


def test_calibration_bands_cover_the_test_and_stay_close_to_the_truth(report):
    assert sum(b["parcels"] for b in report.calibration) == report.test_rows
    assert report.calibration_gap < 0.15
    for band in report.calibration:
        assert 0 <= band["observed"] <= 1 and 0 <= band["predicted"] <= 1


def test_calibration_of_a_perfect_case():
    actual = np.array([0, 0, 0, 1, 1, 1, 1, 1, 0, 1])
    bands = calibration(actual, np.where(actual == 1, 0.9, 0.1))
    assert [round(b["observed"], 1) for b in bands] == [0.0, 1.0] or len(bands) == 2


def test_refitting_on_the_past_gives_a_model(orders):
    from app.delivery import split_by_time

    train, _, _ = split_by_time(orders)
    assert fit(train) is not None
