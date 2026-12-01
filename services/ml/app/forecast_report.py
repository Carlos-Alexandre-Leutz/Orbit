"""Prints the forecast report as Markdown: the model against its baselines, on the simulated data.

python -m app.forecast_report
"""

from __future__ import annotations

import numpy as np

from .forecast import evaluate
from .synthetic import data_hash, generate_sales


def render(days: int = 730, products: int = 8, seed: int = 7) -> str:
    sales = generate_sales(days=days, products=products, seed=seed)
    report = evaluate(sales)
    lines = [
        "# Demand forecast report (simulated data)",
        "",
        f"Data: {len(sales)} rows, {products} products, {days} days, seed {seed}, "
        f"hash {data_hash(sales)}.",
        f"Time split: train before {report.cutoff.date()} ({report.train_rows} product-days), "
        f"test from then on ({report.test_rows} product-days). Stockout days are not scored.",
        "",
        "## Holdout (the last stretch of the calendar)",
        "",
        "| Model | MAE | RMSE | MAPE % |",
        "|---|---|---|---|",
    ]
    for name, score in report.holdout.items():
        lines.append(f"| {name} | {score['mae']:.2f} | {score['rmse']:.2f} | {score['mape']:.1f} |")
    gain = 1 - report.holdout["model"]["mae"] / report.holdout[report.best_baseline]["mae"]
    lines += [
        "",
        f"Best baseline: {report.best_baseline}. The model's MAE is {abs(gain) * 100:.1f}% "
        f"{'lower' if gain > 0 else 'higher'} than the best baseline's.",
        "",
        "## Time-series cross-validation (5 expanding folds, MAE)",
        "",
        "| Fold | Model | Best baseline |",
        "|---|---|---|",
    ]
    for i, fold in enumerate(report.folds, 1):
        lines.append(f"| {i} | {fold['model_mae']:.2f} | {fold['best_baseline_mae']:.2f} |")
    wins = sum(f["model_mae"] < f["best_baseline_mae"] for f in report.folds)
    mean_model = np.mean([f["model_mae"] for f in report.folds])
    mean_base = np.mean([f["best_baseline_mae"] for f in report.folds])
    lines += [
        "",
        f"The model wins {wins} of {len(report.folds)} folds. Mean MAE: model {mean_model:.2f}, "
        f"best baseline {mean_base:.2f}.",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    print(render())
