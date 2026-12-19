"""Offline cross-checks for the main directory, reading collections and daily importer."""

import json
from pathlib import Path
import unittest

import import_daily_quotes as importer
from test_import_daily_quotes import sample_batch

ROOT = Path(__file__).resolve().parents[1]


class ReadingLibraryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        raw = (ROOT / "library-data.js").read_text(encoding="utf-8").strip()
        cls.library = json.loads(raw[len("window.MGL_LIBRARY = "):-1])

    def test_one_theme_per_archived_passage(self):
        library = self.library
        self.assertEqual(len(library["labels"]), 8)
        self.assertEqual(set(library["labels"].values()), importer.READING_THEMES)
        self.assertEqual(set(library["labels"]), set(library["ids"]))
        ids = [item for group in library["ids"].values() for item in group]
        self.assertEqual(len(ids), len(set(ids)))
        audit = json.loads((ROOT / "data/source-audit.json").read_text())["records"]
        self.assertTrue(set(audit) <= set(ids))
        daily = {q["id"] for batch in importer.read_batches(ROOT) for q in batch["notes"]}
        self.assertTrue(set(ids) <= set(audit) | daily)
        self.assertTrue(set(ids).isdisjoint(q["id"] for q in library["entries"]))

    def test_shelves_and_pairs_use_a_single_copy_of_each_passage(self):
        library = self.library
        ids = [item for book in library["books"].values() for item in book["archive"]]
        known = {item for group in library["ids"].values() for item in group}
        self.assertTrue(set(ids) <= known)
        for q in library["entries"]:
            self.assertIn(q["book"], library["books"])
            self.assertIn(q["theme"], library["labels"])
            self.assertTrue(q["url"].startswith("https://"))
            for key in ["en", "zh", "locator", "question", "context", "zhQuestion", "zhContext"]:
                self.assertTrue(q[key].strip(), (q["id"], key))
            ids.append(q["id"])
        self.assertEqual(len(ids), len(set(ids)))
        slugs = set()
        for pair in library["pairs"]:
            self.assertNotIn(pair["slug"], slugs)
            slugs.add(pair["slug"])
            self.assertEqual(len(set(pair["ids"])), 2)
            self.assertTrue(set(pair["ids"]) <= set(ids))

    def test_new_topics_and_both_languages_protected_in_imports(self):
        readings = importer.reading_notes(ROOT)
        self.assertEqual(importer.catalog(ROOT)["reading_count"], len(readings))
        batch = sample_batch()
        for q, theme in zip(batch["notes"], self.library["labels"].values()):
            q["category"] = theme
        importer.validate_batch(batch)
        for key in ("zh", "en"):
            with self.subTest(key=key):
                note = batch["notes"][0].copy()
                note[key] = readings[0][key]
                with self.assertRaisesRegex(importer.ValidationError, "duplicates"):
                    importer.validate_unique(readings, [dict(batch, notes=[note])])

    def test_all_original_pairs_have_two_languages_and_launch_is_protected(self):
        raw = (ROOT / "pair-guide.js").read_text(encoding="utf-8").strip()
        guide = json.loads(raw[len("window.MGL_PAIR_GUIDE = "):-1])
        known = {note["id"] for note in importer.catalog(ROOT)["notes"]}
        self.assertTrue(set(guide["credits"]) <= known)
        self.assertEqual(set(guide["guide"]), {p["slug"] for p in self.library["pairs"]})
        for p in self.library["pairs"]:
            for entry in p["ids"]:
                self.assertEqual(len(guide["credits"][entry]), 3)
            for key in ("nameZh", "comparison", "comparisonZh", "metaphor", "metaphorZh", "modern", "modernZh"):
                self.assertTrue(guide["guide"][p["slug"]][key].strip())
        baseline = importer.comparison_baseline(ROOT)
        self.assertEqual(len(baseline), len(self.library["pairs"]) + 3)
        batch = sample_batch("2026-12-20")
        batch["pair"]["west"] = guide["launch"]["west"]
        with self.assertRaisesRegex(importer.ValidationError, "duplicates"):
            importer.validate_unique(baseline, [batch])
