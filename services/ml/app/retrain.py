"""The weekly retrain: a candidate on new data, the gate, a drift check and a report. It
never promotes.

    python -m app.retrain > report.md"""

from __future__ import annotations

import sys
from datetime import date, timedelta

from . import delivery, forecast
from .drift import drift_report
from .features import FEATURES as DEMAND_FEATURES
from .features import build_dataset
from .gate import render, run
from .synthetic import generate_deliveries, generate_sales


def week_offset(today: date | None = None) -> int:
    """A different simulated week every week, so the retrain sees data it has not seen."""
    year, week, _ = (today or date.today()).isocalendar()
    return year * 100 + week


# The calendar marches on by itself, so its features always differ between two windows;
# watching them says nothing. Only features that come from the data are monitored.
CALENDAR = {"trend", "annual_sin", "annual_cos", "rush", *(f"dow_{d}" for d in range(1, 7))}


def drift_section() -> list[str]:
    """PSI of the features: the data the models learned from against the most recent 90 days.

    Both come from the same simulated world, so any shift is the calendar (trend, the year-end
    rush) and not a different set of products. In a real store the recent window is the real last
    weeks.
    """
    lines = ["| Data | Feature | PSI | Reading |", "|---|---|---|---|"]
    orders = generate_deliveries(seed=11).sort_values("order_date")
    cut = orders["order_date"].max() - timedelta(days=90)
    old_orders = delivery.build_features(orders[orders["order_date"] <= cut])
    new_orders = delivery.build_features(orders[orders["order_date"] > cut])
    watched = [c for c in old_orders.columns if c not in CALENDAR]
    for feature, item in drift_report(old_orders, new_orders, watched).items():
        lines.append(f"| deliveries | {feature} | {item['psi']:.3f} | {item['status']} |")
    sales = forecast.usable(build_dataset(generate_sales(seed=7)))
    cut = sales["date"].max() - timedelta(days=90)
    old_sales, new_sales = sales[sales["date"] <= cut], sales[sales["date"] > cut]
    watched = [f for f in DEMAND_FEATURES if f not in CALENDAR]
    for feature, item in drift_report(old_sales, new_sales, watched).items():
        lines.append(f"| sales | {feature} | {item['psi']:.3f} | {item['status']} |")
    return lines


def main() -> int:
    offset = week_offset()
    results, _ = run(offset)
    print(f"# Weekly retrain report (simulated data, week {offset})\n")
    print("A candidate was trained on new simulated data and judged by the gate.")
    print("Nothing was promoted.\n")
    print("## Gate\n")
    print(render(results))
    print("## Drift (earlier data against the last 90 days)\n")
    print("\n".join(drift_section()))
    print("\nTo promote a candidate a person runs `python -m app.promote` with their name.")
    return 0 if all(r.passed for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
