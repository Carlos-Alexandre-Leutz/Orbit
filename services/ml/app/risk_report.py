"""Prints the delay-risk report as Markdown, on the simulated data.

python -m app.risk_report"""

from __future__ import annotations

from .risk import THRESHOLD, evaluate
from .synthetic import data_hash, generate_deliveries


def render(orders: int = 6000, seed: int = 11) -> str:
    data = generate_deliveries(orders=orders, seed=seed)
    report = evaluate(data)
    m, b = report.model_scores, report.baseline_scores
    lines = [
        "# Delay risk report (simulated data)",
        "",
        f"Data: {len(data)} orders, seed {seed}, hash {data_hash(data)}; "
        f"{data['late'].mean() * 100:.1f}% of the parcels are late.",
        f"Time split: train before {report.cutoff.date()} ({report.train_rows} orders), "
        f"test from then on ({report.test_rows} orders). Flag threshold {THRESHOLD}.",
        "",
        "| Model | ROC-AUC | Precision | Recall | Brier | Flagged |",
        "|---|---|---|---|---|---|",
        f"| logistic regression | {m['roc_auc']:.3f} | {m['precision']:.2f} | {m['recall']:.2f} | "
        f"{m['brier']:.3f} | {m['flagged_share'] * 100:.0f}% |",
        f"| the past share of late parcels | {b['roc_auc']:.3f} | {b['precision']:.2f} | "
        f"{b['recall']:.2f} | {b['brier']:.3f} | {b['flagged_share'] * 100:.0f}% |",
        "",
        "## Calibration (test)",
        "",
        "| Predicted risk | Parcels | Mean predicted | Late in fact |",
        "|---|---|---|---|",
    ]
    for band in report.calibration:
        lines.append(
            f"| {band['from']:.1f} to {band['to']:.1f} | {band['parcels']} | "
            f"{band['predicted'] * 100:.0f}% | {band['observed'] * 100:.0f}% |"
        )
    lines += [
        "",
        f"Mean gap between predicted and observed: {report.calibration_gap * 100:.1f} points.",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    print(render())
