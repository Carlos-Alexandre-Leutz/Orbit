import numpy as np
import pandas as pd
import pytest
from app.synthetic import (
    SIMULATED_NOTICE,
    check_no_formula,
    data_hash,
    generate_deliveries,
    generate_sales,
)


@pytest.fixture(scope="module")
def sales():
    return generate_sales(days=730, products=6, seed=3)


@pytest.fixture(scope="module")
def deliveries():
    return generate_deliveries(orders=5000, seed=5)


def test_the_data_says_it_is_simulated(sales, deliveries):
    for frame in (sales, deliveries):
        assert frame.attrs["simulated"] is True
        assert frame.attrs["notice"] == SIMULATED_NOTICE


def test_same_seed_same_data_and_another_seed_another(sales):
    again = generate_sales(days=730, products=6, seed=3)
    assert data_hash(again) == data_hash(sales)
    assert data_hash(generate_sales(days=730, products=6, seed=4)) != data_hash(sales)


def test_shape_and_values_are_sane(sales):
    assert set(sales.columns) == {
        "date",
        "product_id",
        "units",
        "price",
        "promo",
        "discount_pct",
        "stockout",
    }
    assert len(sales) == 730 * 6
    assert (sales["units"] >= 0).all()
    assert sales["units"].mean() > 5
    with pytest.raises(ValueError):
        generate_sales(days=10)


def test_weekends_sell_more_than_weekdays(sales):
    open_days = sales[sales["stockout"] == 0].copy()
    open_days["weekend"] = open_days["date"].dt.day_of_week >= 5
    by = open_days.groupby(["product_id", "weekend"])["units"].mean().unstack()
    assert (by[True] > by[False]).all()


def test_the_end_of_year_rush_is_visible(sales):
    open_days = sales[sales["stockout"] == 0]
    december = open_days[open_days["date"].dt.month == 12].groupby("product_id")["units"].mean()
    february = open_days[open_days["date"].dt.month == 2].groupby("product_id")["units"].mean()
    assert (december > february).mean() >= 0.8


def test_promotions_lift_sales_and_are_known_ahead(sales):
    open_days = sales[sales["stockout"] == 0]
    lift = open_days.groupby(["product_id", "promo"])["units"].mean().unstack()
    assert (lift[1] > lift[0]).all()
    assert sales["promo"].sum() > 0
    assert ((sales["promo"] == 1) == (sales["discount_pct"] > 0)).all()


def test_there_is_noise_the_same_day_of_the_week_differs(sales):
    one = sales[(sales["product_id"] == "P001") & (sales["stockout"] == 0) & (sales["promo"] == 0)]
    mondays = one[one["date"].dt.day_of_week == 0]["units"]
    assert mondays.std() > 1


def test_stockouts_sell_nothing(sales):
    assert sales["stockout"].sum() > 0
    assert (sales.loc[sales["stockout"] == 1, "units"] == 0).all()


def test_deliveries_grow_with_distance_and_have_a_late_tail(deliveries):
    near = deliveries[deliveries["distance_km"] < 500]["transit_days"].mean()
    far = deliveries[deliveries["distance_km"] > 2500]["transit_days"].mean()
    assert far > near + 2
    assert (deliveries["transit_days"] >= 1).all()
    assert 0.02 < deliveries["late"].mean() < 0.5
    assert (
        deliveries.groupby("express")["transit_days"].mean().loc[1]
        < deliveries.groupby("express")["transit_days"].mean().loc[0]
    )


def test_the_delivery_target_is_not_a_formula_of_its_features(deliveries):
    features = ["distance_km", "weight_kg", "handling_days", "express", "weekday", "month"]
    report = check_no_formula(deliveries, "transit_days", features)
    assert report.ok, report
    assert report.cv_r2 > 0.3  # there is something to learn, but not everything


def test_the_sales_target_is_not_a_formula_of_its_features(sales):
    one = sales[sales["product_id"] == "P001"].copy()
    one["weekday"] = one["date"].dt.day_of_week
    one["doy"] = one["date"].dt.day_of_year
    report = check_no_formula(one, "units", ["weekday", "doy", "promo", "discount_pct"])
    assert report.ok, report


def test_the_guard_catches_a_target_that_is_a_formula():
    rng = np.random.default_rng(0)
    frame = pd.DataFrame({"a": rng.random(500), "b": rng.random(500)})
    frame["y"] = 3 * frame["a"] + 2 * frame["b"]
    assert not check_no_formula(frame, "y", ["a", "b"]).ok
    assert check_no_formula(frame, "y", ["y", "a"]).target_in_features
