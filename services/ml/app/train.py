"""`python -m app.train` trains and saves the models (see app.training)."""

from .registry import ModelStore
from .training import train_all

if __name__ == "__main__":
    for stored in train_all(ModelStore()):
        print(stored.name, stored.version, stored.metadata["metrics"])
