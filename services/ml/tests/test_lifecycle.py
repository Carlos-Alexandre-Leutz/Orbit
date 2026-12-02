import json

import numpy as np
import pandas as pd
import pytest
from app.drift import SIGNIFICANT, STABLE, drift_report, psi, status
from app.gate import main as gate_main
from app.gate import render
from app.lifecycle import PRIMARY, gate, load_reference, skill, summarize, write_reference
from app.registry import ModelStore
from app.retrain import CALENDAR, week_offset
from app.training import train_delivery


def meta(model="delivery_time", value=1.4, baseline=1.5, beats=True):
    metric = PRIMARY[model][0]
    return {
        "name": model,
        "metrics": {metric: value},
        "baseline_metrics": {metric: baseline},
        "best_baseline": "baseline",
        "beats_baseline": beats,
    }


def test_skill_is_the_gain_over_the_baseline_for_both_directions():
    assert skill("delivery_time", {"mae": 1.2}, {"mae": 1.5}) == pytest.approx(0.2)
    assert skill("delivery_time", {"mae": 1.5}, {"mae": 1.5}) == pytest.approx(0.0)
    assert skill("delay_risk", {"roc_auc": 0.75}, {"roc_auc": 0.5}) == pytest.approx(0.5)


def test_a_candidate_that_keeps_the_skill_passes():
    reference = summarize(meta(value=1.4, baseline=1.5))
    assert gate(meta(value=1.4, baseline=1.5), reference).passed
    # A little worse, inside the tolerance: still passes.
    assert gate(meta(value=1.42, baseline=1.5), reference).passed


def test_a_candidate_that_lost_skill_is_blocked_with_the_reason():
    reference = summarize(meta(value=1.2, baseline=1.5))
    result = gate(meta(value=1.5, baseline=1.5, beats=True), reference)
    assert not result.passed
    assert any("lower than the reference" in r for r in result.reasons)


def test_a_candidate_that_does_not_beat_its_baseline_is_blocked_even_with_no_reference():
    result = gate(meta(value=1.6, baseline=1.5, beats=False), None)
    assert not result.passed
    assert any("does not beat its baseline" in r for r in result.reasons)
    assert gate(meta(), None).passed


def test_the_classifier_is_judged_by_roc_auc_where_higher_is_better():
    good = summarize(meta("delay_risk", 0.8, 0.5))
    assert not gate(meta("delay_risk", 0.6, 0.5), good).passed
    assert gate(meta("delay_risk", 0.79, 0.5), good).passed


def test_the_reference_can_be_written_and_read_back(tmp_path):
    path = tmp_path / "metrics" / "reference.json"
    write_reference({"delivery_time": summarize(meta())}, path)
    assert load_reference(path)["delivery_time"]["metric"] == "mae"
    assert load_reference(tmp_path / "none.json") == {}


def test_psi_is_near_zero_for_the_same_distribution_and_large_for_a_shift():
    rng = np.random.default_rng(0)
    base = rng.normal(0, 1, 5000)
    assert psi(base, rng.normal(0, 1, 5000)) < STABLE
    assert psi(base, rng.normal(2, 1, 5000)) > SIGNIFICANT
    assert status(0.05) == "stable" and status(0.15) == "moderate" and status(0.4) == "significant"


def test_psi_handles_a_constant_or_binary_feature():
    assert psi(np.zeros(100), np.zeros(100)) == pytest.approx(0.0, abs=1e-6)
    assert psi(np.array([0] * 90 + [1] * 10), np.array([0] * 50 + [1] * 50)) > SIGNIFICANT


def test_the_drift_report_names_each_feature():
    rng = np.random.default_rng(1)
    old = pd.DataFrame({"a": rng.normal(0, 1, 2000), "b": rng.normal(0, 1, 2000)})
    new = pd.DataFrame({"a": rng.normal(0, 1, 2000), "b": rng.normal(3, 1, 2000)})
    report = drift_report(old, new, ["a", "b"])
    assert report["a"]["status"] == "stable" and report["b"]["status"] == "significant"


def test_the_calendar_features_are_not_watched_for_drift():
    assert {"trend", "rush", "annual_sin"} <= CALENDAR


def test_the_week_changes_the_offset():
    from datetime import date

    assert week_offset(date(2026, 12, 1)) != week_offset(date(2026, 12, 8))


def test_promotion_needs_a_person_and_a_real_version(tmp_path):
    store = ModelStore(tmp_path)
    saved = train_delivery(store, orders=1200, seed=2)
    with pytest.raises(ValueError, match="approved it"):
        store.promote("delivery_time", saved.version, "  ")
    with pytest.raises(ValueError, match="no version"):
        store.promote("delivery_time", "nope", "Carlos")
    assert store.production("delivery_time") is None
    pointer = store.promote("delivery_time", saved.version, "Carlos")
    assert pointer["approved_by"] == "Carlos"
    assert store.production("delivery_time").version == saved.version
    assert json.loads((tmp_path / "delivery_time" / "production.json").read_text())["version"]


def test_the_service_serves_the_promoted_version_not_the_newest(tmp_path):
    store = ModelStore(tmp_path)
    first = train_delivery(store, orders=1200, seed=2)
    train_delivery(store, orders=1200, seed=3)
    store.promote("delivery_time", first.version, "Carlos")
    assert store.current("delivery_time").version == first.version
    assert store.latest("delivery_time").version != first.version


def test_the_gate_passes_on_the_recorded_reference_and_blocks_a_raised_bar(tmp_path):
    # The repository's reference is what CI checks: today's code must pass it.
    assert gate_main([]) == 0
    # Raise the bar above anything the models reach: the same code is now blocked.
    from app import gate as gate_module

    path = tmp_path / "reference.json"
    reference = load_reference()
    for item in reference.values():
        item["skill"] = 0.99
    write_reference(reference, path)
    results, _ = gate_module.run(0, reference_path=path)
    assert not any(r.passed for r in results)
    assert "BLOCKED" in render(results)
