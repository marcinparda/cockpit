import json
from pathlib import Path

CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "contracts"


def example(name: str) -> dict[str, object]:
    """The golden example of a contract, e.g. `payment.requested.v1`."""
    loaded: dict[str, object] = json.loads((CONTRACTS_DIR / f"{name}.json").read_text())
    return loaded
