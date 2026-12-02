"""Promotes a saved model version, on a person's approval.

python -m app.promote MODEL VERSION --approved-by NAME
"""

from __future__ import annotations

import argparse
import json

from .registry import ModelStore


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model")
    parser.add_argument("version")
    parser.add_argument("--approved-by", required=True, help="the person who approved this model")
    args = parser.parse_args(argv)
    print(json.dumps(ModelStore().promote(args.model, args.version, args.approved_by), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
