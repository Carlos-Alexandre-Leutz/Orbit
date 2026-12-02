"""The CI gate: trains a candidate and blocks it if it is worse than the reference.

python -m app.gate                       # exit 1 when a model fails the gate python
-m app.gate --update-reference    # record today's metrics as the reference (review
the diff)"""

from __future__ import annotations

import argparse
import sys
import tempfile
from pathlib import Path

from .lifecycle import (
    DEFAULT_TOLERANCE,
    REFERENCE_PATH,
    gate,
    load_reference,
    summarize,
    write_reference,
)
from .registry import ModelStore
from .training import train_all


def run(
    seed_offset: int = 0,
    tolerance: float = DEFAULT_TOLERANCE,
    reference_path: Path = REFERENCE_PATH,
):
    reference = load_reference(reference_path)
    with tempfile.TemporaryDirectory() as folder:
        candidates = train_all(ModelStore(Path(folder)), seed_offset)
    results = [gate(c.metadata, reference.get(c.name), tolerance) for c in candidates]
    summaries = {c.name: summarize(c.metadata) for c in candidates}
    return results, summaries


def render(results) -> str:
    lines = [
        "| Model | Metric | Candidate | Baseline | Skill | Reference skill | Gate |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in results:
        ref = f"{r.reference_skill:.3f}" if r.reference_skill is not None else "none"
        lines.append(
            f"| {r.model} | {r.metric} | {r.candidate:.3f} | {r.baseline:.3f} | "
            f"{r.skill:.3f} | {ref} | {'passed' if r.passed else 'BLOCKED'} |"
        )
    for r in results:
        for reason in r.reasons:
            lines.append(f"\n- **{r.model}:** {reason}")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed-offset", type=int, default=0)
    parser.add_argument("--tolerance", type=float, default=DEFAULT_TOLERANCE)
    parser.add_argument("--update-reference", action="store_true")
    args = parser.parse_args(argv)
    results, summaries = run(args.seed_offset, args.tolerance)
    print(render(results))
    if args.update_reference:
        write_reference(summaries)
        print(f"Reference written to {REFERENCE_PATH}")
        return 0
    return 0 if all(r.passed for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
