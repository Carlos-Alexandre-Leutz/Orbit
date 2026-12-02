import numpy as np
import pytest
from app.features import FEATURES, MIN_HISTORY, build_dataset, product_features
from app.forecast import BASELINES, evaluate, forecast, metrics, split_by_time, usable
from app.synthetic import generate_sales


@pytest.fixture(scope="module")
def sales():
    return generate_sales(days=730, products=6, seed=21)


@pytest.fixture(scope="module")
def report(sales):
    return evaluate(sales)


def one_product(sales):
    return sales[sales["product_id"] == "P001"].copy()


def test_features_of_a_day_use_only_earlier_days(sales):
    series = one_product(sales)
    before = product_features(series)
    changed = series.copy()
    # Change everything from day 300 on: no row before day 300 may move.
    changed.loc[changed.index[300:], "units"] += 500
    after = product_features(changed)
    day = series["date"].iloc[300]
    same = before[before["date"] < day][FEATURES].to_numpy()
    assert np.allclose(same, after[after["date"] < day][FEATURES].to_numpy())
    # The row of day 300 itself uses days up to 299 only, so it does not move either.
    row = before["date"] == day
    assert np.allclose(before[row][FEATURES], after[after["date"] == day][FEATURES])


def test_the_target_is_not_among_the_features():
    assert "target" not in FEATURES and "units" not in FEATURES


def test_the_first_days_without_history_are_dropped(sales):
    series = one_product(sales)
    assert len(product_features(series)) == len(series) - MIN_HISTORY


def test_the_split_is_in_time_and_every_product_has_both_sides(sales):
    data = usable(build_dataset(sales))
    train, test, cutoff = split_by_time(data)
    assert train["date"].max() < cutoff <= test["date"].min()
    assert set(train["product_id"]) == set(test["product_id"])
    assert 0.2 < len(test) / len(data) < 0.3


def test_stockout_days_are_never_scored(sales):
    data = usable(build_dataset(sales))
    assert (data["stockout"] == 0).all()


def test_metrics_on_a_small_case():
    result = metrics(np.array([10, 0, 20]), np.array([12, 1, 15]))
    assert result["mae"] == pytest.approx((2 + 1 + 5) / 3)
    assert result["rmse"] == pytest.approx(np.sqrt((4 + 1 + 25) / 3))
    # MAPE leaves the zero day out: (2/10 + 5/20) / 2
    assert result["mape"] == pytest.approx(22.5)


def test_the_report_has_the_model_and_every_baseline(report):
    assert set(report.holdout) == {"model", *BASELINES}
    for scores in report.holdout.values():
        assert scores["mae"] > 0 and scores["rmse"] >= scores["mae"]
    assert report.train_rows > report.test_rows > 0


def test_the_model_beats_the_naive_baselines_on_simulated_data(report):
    # This holds for the simulated world only; the model card says so.
    assert report.holdout["model"]["mae"] < report.holdout["naive (yesterday)"]["mae"]
    assert (
        report.holdout["model"]["mae"]
        < report.holdout["seasonal naive (same day last week)"]["mae"]
    )


def test_cross_validation_runs_expanding_folds(report):
    assert len(report.folds) == 5
    assert all(f["model_mae"] > 0 for f in report.folds)


def test_a_forecast_is_a_list_of_non_negative_days(report, sales):
    series = one_product(sales)
    history = series["units"].tolist()
    days = forecast(report.model, history, series["date"].iloc[-1], horizon=14)
    assert len(days) == 14 and all(d >= 0 for d in days)
    # A promotion planned for the next days lifts the forecast.
    promo = forecast(
        report.model, history, series["date"].iloc[-1], 7, promo=[1] * 7, discount_pct=[25] * 7
    )
    assert sum(promo) > sum(days[:7])
    with pytest.raises(ValueError):
        forecast(report.model, history[:10], series["date"].iloc[-1], 3)
