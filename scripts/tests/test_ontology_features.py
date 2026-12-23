"""The ontology seed has one Feature node per member of the Features enum.

Run: make gate-test
"""

import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ENUMS = REPO / "cockpit-api" / "src" / "services" / "authorization" / "permissions" / "enums.py"
SEED = REPO / "docs" / "ontology" / "seed.cypher"


class OntologyFeaturesTest(unittest.TestCase):
    def test_seed_features_equal_the_enum(self) -> None:
        enum_source = ENUMS.read_text().split("class Features", 1)[1]
        enum_values = re.findall(r'^\s+\w+ = "(\w+)"', enum_source, re.MULTILINE)
        seeded = re.findall(r"MERGE \(:Feature \{id: 'feature:(\w+)', name: '(\w+)'", SEED.read_text())
        self.assertTrue(enum_values)
        self.assertTrue(all(ident == name for ident, name in seeded))
        self.assertEqual(sorted(name for _, name in seeded), sorted(enum_values))


if __name__ == "__main__":
    unittest.main()
