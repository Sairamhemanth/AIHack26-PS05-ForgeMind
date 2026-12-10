"""Verify saved weights, stock decisions, data provenance and import isolation."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import joblib
import numpy as np

from src.inventory import replenish
from src.pipeline import ROOT, load_data
from src.server import import_dataset, parse_csv


class PipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.example = ROOT / "app/assets/example-dataset.zip"
        cls.dashboard = json.loads((ROOT / "app/dashboard.json").read_text())
        with ZipFile(cls.example) as archive:
            cls.files = {n: archive.read(n).decode() for n in archive.namelist()}

    def test_original_weights_reproduce_all_published_forecasts(self):
        with TemporaryDirectory() as tmp:
            raw = Path(tmp)
            for name, content in self.files.items():
                (raw/name).write_text(content)
            plan = load_data(raw)
            future = plan[plan.date >= self.dashboard["as_of"]].sort_values(["store", "sku", "date"])
            saved = joblib.load(ROOT / "models/forecast.joblib")["model"]
            expected = [d["forecast"] for s in self.dashboard["series"] for d in s["daily"]]
            np.testing.assert_allclose(saved.predict(future), expected, atol=1e-8)

    def test_complete_import_and_original_order_policy(self):
        before = (ROOT / "models/forecast.joblib").read_bytes()
        result = import_dataset({"files": self.files, "synthetic": True})
        self.assertEqual(result["source"], "synthetic")
        self.assertEqual(result["report"]["overall"], self.dashboard["report"]["overall"])
        self.assertEqual(result["report"]["simulation"], self.dashboard["report"]["simulation"])
        self.assertEqual(before, (ROOT / "models/forecast.joblib").read_bytes())
        for s in result["series"]:
            demand = sum(x["forecast"] for x in s["daily"][:s["lead_time"]+1])
            target,safety,units = replenish(demand,s["lead_time"],s["rmse"],s["position"],s["pack_size"])
            self.assertEqual((target,units),(s["target"],s["order"]))
            self.assertAlmostEqual(safety,s["safety_stock"])
            self.assertTrue(all(x["lower"]<=x["forecast"]<=x["upper"] for x in s["daily"]))

    def test_import_without_truth_has_no_simulated_inventory_claim(self):
        files = {n:c for n,c in self.files.items() if n!="simulation_truth.csv"}
        self.assertIsNone(import_dataset({"files":files})["report"]["simulation"])

    def test_stock_price_alternatives_match_original_weights(self):
        with TemporaryDirectory() as tmp:
            raw = Path(tmp)
            for name, contents in self.files.items():
                (raw / name).write_text(contents)
            frame = load_data(raw)
            first = frame.loc[frame.date == self.dashboard["as_of"]].sort_values(["store", "sku"]).copy()
            saved = joblib.load(ROOT / "models/forecast.joblib")["model"]
            for rule in ("hold", "scarce", "surplus"):
                options = [s["price_options"][rule] for s in self.dashboard["series"]]
                predicted = saved.predict(first.assign(price=[r["price"] for r in options]))
                np.testing.assert_allclose(predicted, [r["forecast"] for r in options])
                self.assertTrue(all(r["lower"] <= r["forecast"] <= r["upper"] for r in options))

    def test_invalid_inputs(self):
        for text in ["date,sku,units\n2026-01-01,A,3",
                     "date,store,sku,units\n2026-01-01,X,A,-1",
                     "date,store,sku,units\n2026-01-01,X,A,inf",
                     "date,store,sku,units\n2026-01-01,X,A,3\n2026-01-01,X,A,4"]:
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse_csv("demand.csv",text)
        with self.assertRaises(ValueError):
            import_dataset({"files":{"demand.csv":""}})


if __name__ == "__main__":
    unittest.main()
