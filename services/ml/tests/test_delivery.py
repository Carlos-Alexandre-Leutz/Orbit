import numpy as np
import pandas as pd
import pytest
from app.delivery import (
    FEATURES,
    TARGET,
    build_features,
    estimate,
    evaluate,
    fit,
    metrics,
    split_by_time,
)
from app.synthetic import check_no_formula, generate_deliveries


@pytest.fixture(scope="module")
def orders():
    return generate_deliveries(orders=6000, seed=31)


@pytest.fixture(scope="module")
def report(orders):
    return evaluate(orders)


def test_the_features_never_include_the_target_or_the_promise(orders):
    assert TARGET not in FEATURES
    assert "promised_days" not in FEATURES and "late" not in FEATURES
    frame = build_features(orders)
    assert list(frame.columns) == FEATURES
    assert not frame.isna().any().any()


def test_the_target_is_not_a_formula_of_the_features(orders):
    frame = pd.concat([build_features(orders), orders[[TARGET]]], axis=1)
    assert check_no_formula(frame, TARGET, FEATURES).ok


def test_the_split_is_in_time(orders):
    train, test, cutoff = split_by_time(orders)
    assert train["order_date"].max() < cutoff <= test["order_date"].min()
    assert 0.2 < len(test) / len(orders) < 0.3


def test_metrics_on_a_small_case():
    result = metrics(np.array([3, 5, 10]), np.array([4, 5, 7]))
    assert result["mae"] == pytest.approx((1 + 0 + 3) / 3)
    assert result["rmse"] == pytest.approx(np.sqrt((1 + 0 + 9) / 3))
    assert result["bias"] == pytest.approx((1 + 0 - 3) / 3)
    assert result["within_1_day"] == pytest.approx(2 / 3)


def test_the_report_has_the_model_and_three_baselines(report):
    assert set(report.holdout) == {
        "model",
        "same for everyone (training mean)",
        "state average",
        "the store's promise",
    }
    assert report.train_rows > report.test_rows > 0


def test_the_model_beats_the_same_for_everyone_baseline(report):
    # Distance explains most of the transit, so any model that reads it beats a single number.
    assert (
        report.holdout["model"]["mae"] < report.holdout["same for everyone (training mean)"]["mae"]
    )


def test_the_up_to_estimate_covers_about_the_share_it_promises(report):
    assert 0.7 < report.upper_coverage < 0.95


def test_farther_and_express_and_rush_change_the_estimate_the_right_way(report):
    near = estimate(report.model, 400, 2, 1, 3)
    far = estimate(report.model, 3000, 2, 1, 3)
    assert far["transit_days"] > near["transit_days"] + 1
    assert (
        estimate(report.model, 1500, 2, 1, 3, express=True)["transit_days"]
        < estimate(report.model, 1500, 2, 1, 3)["transit_days"]
    )
    assert (
        estimate(report.model, 1500, 2, 1, 12)["transit_days"]
        > estimate(report.model, 1500, 2, 1, 3)["transit_days"]
    )
    assert near["transit_days_upper"] > near["transit_days"] >= 1


def test_a_model_trained_on_the_past_can_be_refit(orders):
    train, _, _ = split_by_time(orders)
    assert fit(train).upper_margin >= 0
