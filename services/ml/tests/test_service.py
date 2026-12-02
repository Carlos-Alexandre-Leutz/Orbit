import json

import pytest
from app.main import app
from app.registry import ModelStore
from app.training import train_delivery, train_demand
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    import os

    folder = tmp_path_factory.mktemp("models")
    os.environ["MODEL_DIR"] = str(folder)
    with TestClient(app) as test_client:
        yield test_client
    os.environ.pop("MODEL_DIR", None)


def test_health_lists_the_models_and_their_versions(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["service"] == "ml"
    assert set(body["models"]) == {"demand_forecast", "delivery_time", "delay_risk"}


def test_models_endpoint_shows_metrics_and_says_the_data_is_simulated(client):
    items = client.get("/models").json()
    assert {m["name"] for m in items} == {"demand_forecast", "delivery_time", "delay_risk"}
    for item in items:
        assert item["simulated"] is True
        assert item["metrics"]
        assert item["best_baseline"] and "beats_baseline" in item
        assert item["data_hash"] and item["version"]


def test_forecast_returns_dated_days_and_the_model_version(client):
    history = [20 + (i % 7) for i in range(60)]
    response = client.post(
        "/forecast", json={"history": history, "last_date": "2025-03-31", "horizon": 5}
    )
    assert response.status_code == 200
    body = response.json()
    assert [d["date"] for d in body["forecast"]][0] == "2025-04-01"
    assert len(body["forecast"]) == 5 and all(d["units"] >= 0 for d in body["forecast"])
    assert body["model"]["name"] == "demand_forecast" and body["simulated"] is True


def test_forecast_refuses_bad_input(client):
    base = {"history": [10.0] * 40, "last_date": "2025-03-31"}
    assert client.post("/forecast", json={**base, "history": [10.0] * 5}).status_code == 422
    assert client.post("/forecast", json={**base, "history": [-1.0] * 40}).status_code == 422
    assert client.post("/forecast", json={**base, "horizon": 99}).status_code == 422
    assert client.post("/forecast", json={**base, "horizon": 3, "promo": [1]}).status_code == 422


def test_a_planned_promotion_lifts_the_forecast(client):
    base = {"history": [20.0] * 60, "last_date": "2025-03-31", "horizon": 3}
    plain = client.post("/forecast", json=base).json()["forecast"]
    promo = client.post(
        "/forecast", json={**base, "promo": [1, 1, 1], "discount_pct": [25, 25, 25]}
    ).json()["forecast"]
    assert sum(d["units"] for d in promo) > sum(d["units"] for d in plain)


def test_delivery_estimate_by_state_or_by_distance_and_adds_handling(client):
    near = client.post("/delivery/estimate", json={"state": "SP", "weekday": 1, "month": 3})
    far = client.post(
        "/delivery/estimate", json={"state": "AM", "weekday": 1, "month": 3, "handling_days": 2}
    )
    assert near.status_code == far.status_code == 200
    assert far.json()["transit_days"] > near.json()["transit_days"]
    assert far.json()["total_days"] == pytest.approx(far.json()["transit_days"] + 2, abs=0.02)
    assert far.json()["transit_days_upper"] > far.json()["transit_days"]
    by_km = client.post("/delivery/estimate", json={"distance_km": 700, "weekday": 1, "month": 3})
    assert by_km.status_code == 200


def test_delivery_estimate_refuses_what_it_cannot_answer(client):
    ok = {"weekday": 1, "month": 3}
    assert client.post("/delivery/estimate", json=ok).status_code == 422
    assert client.post("/delivery/estimate", json={**ok, "state": "ZZ"}).status_code == 422
    assert (
        client.post("/delivery/estimate", json={**ok, "state": "SP", "month": 13}).status_code
        == 422
    )


def test_models_are_saved_with_their_metadata_and_loaded_back(tmp_path):
    store = ModelStore(tmp_path)
    saved = train_delivery(store, orders=1500, seed=3)
    folder = tmp_path / "delivery_time" / saved.version
    assert (folder / "model.joblib").is_file()
    meta = json.loads((folder / "metadata.json").read_text())
    assert meta["version"] == saved.version and meta["simulated"] is True
    assert {"scikit-learn", "numpy", "pandas"} <= set(meta["libraries"])
    assert meta["data_hash"] and meta["metrics"]["mae"] > 0
    loaded = store.latest("delivery_time")
    assert loaded is not None and loaded.version == saved.version
    assert store.latest("nothing") is None


def test_a_newer_version_is_the_latest(tmp_path):
    store = ModelStore(tmp_path)
    first = train_demand(store, days=200, products=2, seed=1)
    second = train_demand(store, days=200, products=2, seed=2)
    assert store.versions("demand_forecast") == sorted([first.version, second.version])
    assert store.latest("demand_forecast").version == second.version


def test_delay_risk_is_a_probability_that_grows_with_a_tight_promise(client):
    base = {"state": "AM", "weekday": 4, "month": 12}
    tight = client.post("/delivery/risk", json={**base, "promised_days": 3}).json()
    loose = client.post("/delivery/risk", json={**base, "promised_days": 14}).json()
    assert 0 <= loose["late_probability"] < tight["late_probability"] <= 1
    assert tight["flagged"] is True and tight["simulated"] is True
    assert tight["model"]["name"] == "delay_risk"
    assert (
        client.post(
            "/delivery/risk", json={"weekday": 1, "month": 3, "promised_days": 3}
        ).status_code
        == 422
    )
