"""Where trained models live on disk, with the facts a person needs to trust them.

A model is saved with joblib next to a `metadata.json`: its name and version, when it was
trained, how it scored against its baseline, a fingerprint of the data, and the versions
of the libraries (a scikit-learn model loaded by another version can misbehave, so the
version is part of the record). Models are only ever loaded from this directory, which the
service writes itself: joblib files are pickles, so a file from anywhere else must never
be loaded."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn


def default_dir() -> Path:
    return Path(os.environ.get("MODEL_DIR", "models"))


@dataclass
class Stored:
    name: str
    version: str
    model: Any
    metadata: dict[str, Any]


class ModelStore:
    def __init__(self, root: Path | None = None):
        self.root = Path(root) if root is not None else default_dir()

    def save(self, name: str, model: Any, metadata: dict[str, Any]) -> Stored:
        """Writes a new version. The version is the training time plus the data fingerprint."""
        trained_at = datetime.now(UTC)
        version = f"{trained_at:%Y%m%d%H%M%S%f}-{metadata.get('data_hash', 'nodata')[:8]}"
        folder = self.root / name / version
        folder.mkdir(parents=True, exist_ok=False)
        record = {
            "name": name,
            "version": version,
            "trained_at": trained_at.isoformat(),
            "libraries": {
                "scikit-learn": sklearn.__version__,
                "numpy": np.__version__,
                "pandas": pd.__version__,
                "joblib": joblib.__version__,
            },
            "simulated": True,
            **metadata,
        }
        joblib.dump(model, folder / "model.joblib")
        (folder / "metadata.json").write_text(json.dumps(record, indent=2, default=str))
        return Stored(name, version, model, record)

    def versions(self, name: str) -> list[str]:
        folder = self.root / name
        if not folder.is_dir():
            return []
        return sorted(p.name for p in folder.iterdir() if (p / "model.joblib").is_file())

    def load(self, name: str, version: str) -> Stored:
        folder = self.root / name / version
        metadata = json.loads((folder / "metadata.json").read_text())
        return Stored(name, version, joblib.load(folder / "model.joblib"), metadata)

    def promote(self, name: str, version: str, approved_by: str) -> dict[str, Any]:
        """Makes a version the one the service uses. A person has to say who approved it."""
        if not approved_by.strip():
            raise ValueError("a promotion needs the name of the person who approved it")
        if version not in self.versions(name):
            raise ValueError(f"{name} has no version {version}")
        pointer = {
            "version": version,
            "approved_by": approved_by.strip(),
            "promoted_at": datetime.now(UTC).isoformat(),
        }
        (self.root / name / "production.json").write_text(json.dumps(pointer, indent=2))
        return pointer

    def production(self, name: str) -> Stored | None:
        """The version a person promoted; none until the first promotion."""
        path = self.root / name / "production.json"
        if not path.is_file():
            return None
        version = json.loads(path.read_text())["version"]
        return self.load(name, version) if version in self.versions(name) else None

    def current(self, name: str) -> Stored | None:
        """What the service serves: the promoted version, else the newest one."""
        return self.production(name) or self.latest(name)

    def latest(self, name: str) -> Stored | None:
        versions = self.versions(name)
        return self.load(name, versions[-1]) if versions else None
