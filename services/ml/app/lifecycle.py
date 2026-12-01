"""The life of a model after it is trained: the gate that blocks a worse one, and the weekly
check.

A model is not served because it was trained, but because it passed a gate and a person
promoted it:

1. **The gate.** A candidate is refused if it does not beat its own baseline, or if its
main metric is worse than the reference (the metrics the repository records for the model
that is accepted today) by more than a tolerance. The reference lives in
`metrics/reference.json` and is changed in a pull request, so a person reads every change
to what "good enough" means. 2. **The approval.** `python -m app.promote` makes a version
the served one and needs the name of the person who approved it. Nothing promotes itself.
3. **The weekly retrain** (`python -m app.retrain`, scheduled in GitHub Actions) trains a
candidate on new data, runs the gate, checks for drift and writes a report. It never
promotes."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

# The metric each model is judged by, and whether lower or higher is better.
PRIMARY = {
    "demand_forecast": ("mae", "min"),
    "delivery_time": ("mae", "min"),
    "delay_risk": ("roc_auc", "max"),
}
REFERENCE_PATH = Path(__file__).resolve().parent.parent / "metrics" / "reference.json"
DEFAULT_TOLERANCE = (
    0.05  # a candidate may have 0.05 less skill than the reference before it is blocked
)


def skill(model: str, metrics: dict[str, float], baseline: dict[str, float]) -> float:
    """How much better than the baseline: 0 is no better, 1 is perfect. Comparable across data
    sets.

        For an error (lower is better) it is `1 - error / baseline error`. For the ROC-AUC it
        is how far above chance (0.5) the model is, out of the 0.5 that is possible. Raw
        errors are not comparable from one week of data to the next, because the volumes
        change; the skill over the baseline is."""
    name, direction = PRIMARY[model]
    value, base = float(metrics[name]), float(baseline[name])
    if direction == "min":
        return 1 - value / base
    return (value - base) / (1 - base) if base < 1 else 0.0


@dataclass
class GateResult:
    model: str
    metric: str
    candidate: float  # the main metric, as the report shows it
    skill: float
    reference_skill: float | None
    baseline: float
    passed: bool
    reasons: list[str] = field(default_factory=list)


def summarize(metadata: dict[str, Any]) -> dict[str, Any]:
    """What the reference file keeps of one trained model."""
    model = metadata["name"]
    metric, direction = PRIMARY[model]
    return {
        "metric": metric,
        "direction": direction,
        "value": float(metadata["metrics"][metric]),
        "baseline": float(metadata["baseline_metrics"][metric]),
        "best_baseline": metadata["best_baseline"],
        "skill": skill(model, metadata["metrics"], metadata["baseline_metrics"]),
    }


def gate(
    metadata: dict[str, Any],
    reference: dict[str, Any] | None,
    tolerance: float = DEFAULT_TOLERANCE,
) -> GateResult:
    """Decides whether a candidate may be promoted. Every reason it fails is listed."""
    model = metadata["name"]
    metric, _ = PRIMARY[model]
    value = float(metadata["metrics"][metric])
    baseline = float(metadata["baseline_metrics"][metric])
    mine = skill(model, metadata["metrics"], metadata["baseline_metrics"])
    ref = float(reference["skill"]) if reference else None
    reasons: list[str] = []
    if not metadata.get("beats_baseline"):
        reasons.append(f"does not beat its baseline ({metric} {value:.3f} against {baseline:.3f})")
    if ref is not None and mine < ref - tolerance:
        reasons.append(
            f"skill {mine:.3f} is lower than the reference {ref:.3f} by more than {tolerance:.2f}"
        )
    return GateResult(model, metric, value, mine, ref, baseline, not reasons, reasons)


def load_reference(path: Path = REFERENCE_PATH) -> dict[str, Any]:
    return json.loads(path.read_text()) if path.is_file() else {}


def write_reference(summaries: dict[str, Any], path: Path = REFERENCE_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(summaries, indent=2, sort_keys=True) + "\n")
