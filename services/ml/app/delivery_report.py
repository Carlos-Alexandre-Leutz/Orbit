"""Prints the delivery-time report as Markdown: the model against its baselines, on the simulated
data.

    python -m app.delivery_report"""

from __future__ import annotations

from .delivery import evaluate
from .synthetic import data_hash, generate_deliveries


def render(orders: int = 6000, seed: int = 11) -> str:
    data = generate_deliveries(orders=orders, seed=seed)
    report = evaluate(data)
    lines = [
        "# Delivery time report (simulated data)",
        "",
        f"Data: {len(data)} orders, seed {seed}, hash {data_hash(data)}.",
        f"Time split: train before {report.cutoff.date()} ({report.train_rows} orders), "
        f"test from then on ({report.test_rows} orders).",
        "",
        "| Model | MAE (days) | RMSE (days) | Bias (days) | Within 1 day |",
        "|---|---|---|---|---|",
    ]
    for name, score in report.holdout.items():
        lines.append(
            f"| {name} | {score['mae']:.2f} | {score['rmse']:.2f} | {score['bias']:+.2f} | "
            f"{score['within_1_day'] * 100:.0f}% |"
        )
    gain = 1 - report.holdout["model"]["mae"] / report.holdout[report.best_baseline]["mae"]
    lines += [
        "",
        f"Best baseline: {report.best_baseline}. The model's MAE is {abs(gain) * 100:.1f}% "
        f"{'lower' if gain > 0 else 'higher'} than the best baseline's.",
        f'The "up to" estimate (usual days plus {report.model.upper_margin:.2f}) covers '
        f"{report.upper_coverage * 100:.0f}% of the test parcels; it aims at 80%.",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    print(render())
