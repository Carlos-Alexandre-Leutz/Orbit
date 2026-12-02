from app.main import app
from fastapi.testclient import TestClient


def test_health_answers_without_models_loaded():
    # No lifespan here, so no model is loaded: the service still says it is up.
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "ml", "models": {}}


def test_the_routes_are_the_documented_ones():
    docs = ("/openapi.json", "/docs", "/docs/oauth2-redirect", "/redoc")
    paths = {route.path for route in app.routes if route.path not in docs}
    assert paths == {"/health", "/models", "/forecast", "/delivery/estimate", "/delivery/risk"}


def test_a_prediction_before_the_models_are_loaded_is_a_503_not_a_crash():
    response = TestClient(app).post(
        "/delivery/estimate", json={"state": "SP", "weekday": 1, "month": 3}
    )
    assert response.status_code == 503
