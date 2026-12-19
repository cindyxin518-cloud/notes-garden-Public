"""Offline regression tests for batch validation, retries, and the existing notes UI."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import import_daily_quotes as importer


REPOSITORY = Path(__file__).resolve().parent.parent
NODE = os.environ.get("NODE_BINARY") or shutil.which("node")


def sample_pair(day):
    pair = {"id": "pair-" + day, "name": "Fixture", "nameZh": "测试",
            "title": f"Question for {day}?", "zh": f"测试题目{day}？",
            "comparison": "Comparison", "comparisonZh": "对照解读",
            "metaphor": "A test bridge", "metaphorZh": "测试用的一座桥",
            "modern": "Modern example", "modernZh": "现代场景",
            "ask": "A question?", "askzh": "反思问题？"}
    for side, label in (("east", "东"), ("west", "西")):
        pair[side] = {
            "author": "Writer " + side, "authorZh": label + "方作者",
            "work": "Test " + side, "workZh": label + "方作品", "date": "1800", "dateZh": "1800 年",
            "locator": "Part I", "locatorZh": "第一节", "originalLanguage": "English",
            "version": "Offline fixture", "versionZh": "测试译文", "url": "https://example.org/" + side,
            "en": f"Offline excerpt {side} {day}.", "zh": f"{label}方的测试选段{day}。",
            "context": "Fixture context", "zhContext": "测试背景", "verification": "Offline test only."}
    return pair


def sample_batch(day="2026-10-24", prefix=""):
    notes = []
    for number, letter in enumerate("ABCDEFGHIJ", 1):
        original = f"{prefix}Fictional test passage {letter}"
        notes.append({
            "id": f"daily-{day}-{number:02d}",
            "zh": f"{prefix}独立测试样例{letter}。",
            "en": original,
            "category": "Time & Loss",
            "source": f"Test author {letter} · Fixture work",
            "reference": {
                "author": f"Test author {letter}", "work": "Fixture work", "date": "1900",
                "locator": f"Test section {letter}", "url": f"https://example.com/fixture/{letter}",
                "sourceType": "测试", "originalLanguage": "英语",
                "chineseStatus": "测试译文", "englishStatus": "测试原文",
                "originalText": original, "context": "测试背景说明。",
                "question": "这是测试问题？", "verification": "仅为离线测试数据。",
            },
        })
    batch = {"schema_version": 1, "date": day, "timezone": importer.TIMEZONE,
             "expected_count": 10, "notes": notes}
    if day > importer.LAST_LEGACY_BATCH:
        for i, note in enumerate(notes, 1):
            note["reference"].update(authorZh=f"测试作者{i}", workZh="《测试作品》", dateZh="1900 年")
        batch["pair"] = sample_pair(day)
    return batch


class DailyQuoteTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        shutil.copyfile(REPOSITORY / "script.js", self.root / "script.js")
        self.candidate = self.root / "candidate.json"

    def tearDown(self):
        self.temporary.cleanup()

    def candidate_file(self, batch):
        self.candidate.write_text(json.dumps(batch, ensure_ascii=False), encoding="utf-8")
        return self.candidate

    def test_complete_batch_is_imported_and_matches_generated_output(self):
        result = importer.process(self.root, self.candidate_file(sample_batch()))
        self.assertEqual(result["status"], "imported")
        self.assertEqual(result["daily_count"], 10)
        self.assertEqual(importer.process(self.root, check=True)["status"], "valid")
        saved = json.loads((self.root / "data/quote-batches/2026-10-24.json").read_text())
        self.assertEqual(len(saved["notes"]), 10)
        self.assertTrue(all("nl" not in note for note in saved["notes"]))

    def test_new_batches_only_accept_one_current_topic_and_keep_the_topic_on_rebuild(self):
        batch = sample_batch("2026-12-20")
        for label in ("Life", "Others", "Wisdom", "Ancient Wisdom", "", ["Relationships"]):
            batch["notes"][3]["category"] = label
            with self.subTest(label=label), self.assertRaisesRegex(importer.ValidationError, "choose one topic"):
                importer.process(self.root, self.candidate_file(batch))
            self.assertFalse((self.root / "daily-quotes.js").exists())
        labels = sorted(importer.READING_THEMES)
        for index, note in enumerate(batch["notes"]):
            note["category"] = labels[index % len(labels)]
        importer.process(self.root, self.candidate_file(batch))
        expected = importer.validate_batch(batch)
        self.assertEqual(importer.read_batches(self.root), [expected])
        self.assertEqual([q["category"] for q in expected["notes"]], [q["category"] for q in batch["notes"]])
        self.assertEqual((self.root / "daily-quotes.js").read_text(), importer.daily_script([expected]))
        self.assertEqual(importer.process(self.root, rebuild=True)["status"], "unchanged")

    def test_dated_credits_are_required_in_both_languages_before_writing(self):
        for field in importer.BILINGUAL_FIELDS:
            batch = sample_batch("2026-12-20")
            del batch["notes"][4]["reference"][field]
            with self.subTest(missing=field), self.assertRaisesRegex(importer.ValidationError, field):
                importer.process(self.root, self.candidate_file(batch))
        for key, value in [("author", "作者"), ("workZh", "An English title"), ("dateZh", "1900 AD"),
                           ("en", "只有中文"), ("zh", "English only"), ("source", "中文来源")]:
            batch = sample_batch("2026-12-20")
            note = batch["notes"][3]
            (note if key in note else note["reference"])[key] = value
            with self.subTest(field=key), self.assertRaisesRegex(importer.ValidationError, key):
                importer.process(self.root, self.candidate_file(batch))
        self.assertFalse((self.root / "daily-quotes.js").exists())

    def test_legacy_replay_preserves_history_but_cannot_seed_a_new_batch(self):
        batch = sample_batch("2026-12-19")
        batch["notes"][0]["category"] = "Life"
        path = self.candidate_file(batch)
        with self.assertRaisesRegex(importer.ValidationError, "choose one topic"):
            importer.process(self.root, path)
        archive = self.root / "data/quote-batches/2026-12-19.json"
        archive.parent.mkdir(parents=True, exist_ok=True)
        archive.write_bytes(path.read_bytes())
        importer.process(self.root, rebuild=True)
        self.assertEqual(importer.process(self.root, path)["status"], "unchanged")
        self.assertEqual(archive.read_bytes(), path.read_bytes())
        later = sample_batch("2026-12-20")
        later["notes"][0]["category"] = "Life"
        with self.assertRaisesRegex(importer.ValidationError, "choose one topic"):
            importer.validate_batch(later, archived=True)

    def test_nine_notes_cannot_create_any_batch_or_script(self):
        batch = sample_batch()
        batch["notes"].pop()
        with self.assertRaisesRegex(importer.ValidationError, "exactly 10"):
            importer.process(self.root, self.candidate_file(batch))
        self.assertFalse((self.root / "daily-quotes.js").exists())
        self.assertFalse((self.root / "data").exists())

    def test_incomplete_or_unusable_reading_cannot_publish_the_ten_notes(self):
        for damage in (lambda b: b.pop("pair"), lambda b: b.update(pair=[b["pair"]]),
                       lambda b: b["pair"].update(id="pair-2026-12-19"),
                       lambda b: b["pair"].pop("modernZh"), lambda b: b["pair"].update(askzh="English"),
                       lambda b: b["pair"]["east"].update(url="javascript:invalid"),
                       lambda b: b["pair"]["west"].update(context="仅有中文"),
                       lambda b: b["pair"]["west"].pop("verification"),
                       lambda b: b["pair"]["east"].update(zh=b["notes"][0]["zh"])):
            batch = sample_batch("2026-12-20")
            damage(batch)
            with self.assertRaises(importer.ValidationError):
                importer.process(self.root, self.candidate_file(batch))
            self.assertFalse((self.root / "daily-quotes.js").exists())
            self.assertFalse((self.root / "data").exists())

    def test_paired_history_is_append_only_and_regenerates_with_quotes(self):
        first = sample_batch("2026-12-20")
        second = sample_batch("2026-12-21", "Another ")
        importer.process(self.root, self.candidate_file(first))
        for key in ("title", "east", "west"):
            duplicate = dict(second, pair={**second["pair"], key: first["pair"][key]})
            with self.assertRaisesRegex(importer.ValidationError, "duplicates"):
                importer.process(self.root, self.candidate_file(duplicate))
        importer.process(self.root, self.candidate_file(second))
        self.assertEqual(importer.process(self.root, self.candidate)["status"], "unchanged")
        js = self.root / "daily-quotes.js"
        original = js.read_bytes()
        data = json.loads(original.decode().split(" = ", 1)[1].strip()[:-1])
        self.assertEqual([first["pair"], second["pair"]], data["pairs"])
        self.assertEqual(len(data["notes"]), 20)
        first["pair"]["modernZh"] = "不应覆盖已有内容。"
        with self.assertRaisesRegex(importer.ValidationError, "immutable"):
            importer.process(self.root, self.candidate_file(first))
        js.write_text("partial")
        importer.process(self.root, rebuild=True)
        self.assertEqual(original, js.read_bytes())

    def test_same_day_retry_changes_neither_file_nor_ids(self):
        self.candidate_file(sample_batch())
        importer.process(self.root, self.candidate)
        files = [self.root / "daily-quotes.js", self.root / "data/quote-batches/2026-10-24.json"]
        before = [(path.read_bytes(), path.stat().st_mtime_ns) for path in files]
        self.assertEqual(importer.process(self.root, self.candidate)["status"], "unchanged")
        self.assertEqual(before, [(path.read_bytes(), path.stat().st_mtime_ns) for path in files])
        changed = sample_batch()
        changed["notes"][0]["reference"]["context"] = "Changed context."
        with self.assertRaisesRegex(importer.ValidationError, "immutable"):
            importer.process(self.root, self.candidate_file(changed))

    def test_legacy_translation_and_source_text_both_block_duplicates(self):
        legacy = importer.legacy_notes(self.root)
        for field in ("zh", "originalText"):
            batch = sample_batch()
            if field == "zh":
                batch["notes"][0]["zh"] = " “ " + legacy[0]["zh"] + " ” "
            else:
                batch["notes"][0]["reference"]["originalText"] = legacy[0]["en"]
            with self.assertRaisesRegex(importer.ValidationError, "duplicates base-0"):
                importer.process(self.root, self.candidate_file(batch))
        self.assertFalse((self.root / "daily-quotes.js").exists())

    def test_previous_batch_and_within_batch_duplicates_are_rejected(self):
        batch = sample_batch()
        batch["notes"][1]["en"] = batch["notes"][0]["en"]
        with self.assertRaisesRegex(importer.ValidationError, "duplicates daily-"):
            importer.process(self.root, self.candidate_file(batch))
        importer.process(self.root, self.candidate_file(sample_batch()))
        next_day = sample_batch("2026-10-25")
        with self.assertRaisesRegex(importer.ValidationError, "duplicates daily-"):
            importer.process(self.root, self.candidate_file(next_day))
        self.assertFalse((self.root / "data/quote-batches/2026-10-25.json").exists())

    def test_missing_reference_dutch_fields_bad_dates_and_unstable_ids_are_rejected(self):
        batches = []
        batch = sample_batch()
        del batch["notes"][0]["reference"]["locator"]
        batches.append(batch)
        batch = sample_batch()
        batch["notes"][0]["nl"] = "No Dutch for new records."
        batches.append(batch)
        batch = sample_batch()
        batch["date"] = "2026-02-30"
        batches.append(batch)
        batch = sample_batch()
        batch["notes"][0]["id"] = "unstable"
        batches.append(batch)
        for batch in batches:
            with self.assertRaises(importer.ValidationError):
                importer.process(self.root, self.candidate_file(batch))

    def test_dry_run_does_not_write_and_rebuild_recovers_interrupted_generation(self):
        self.candidate_file(sample_batch())
        self.assertEqual(importer.process(self.root, self.candidate, check=True)["status"], "valid")
        self.assertFalse((self.root / "daily-quotes.js").exists())
        importer.process(self.root, self.candidate)
        saved = (self.root / "data/quote-batches/2026-10-24.json").read_bytes()
        (self.root / "daily-quotes.js").write_text("interrupted generation", encoding="utf-8")
        with self.assertRaisesRegex(importer.ValidationError, "--rebuild"):
            importer.process(self.root, check=True)
        self.assertEqual(importer.process(self.root, rebuild=True)["status"], "rebuilt")
        self.assertEqual(saved, (self.root / "data/quote-batches/2026-10-24.json").read_bytes())
        self.assertEqual(importer.process(self.root, check=True)["status"], "valid")

    @unittest.skipUnless(NODE, "Set NODE_BINARY to run the JavaScript compatibility check")
    def test_old_ids_order_and_dutch_translations_survive_and_new_sources_render(self):
        importer.process(self.root, self.candidate_file(sample_batch()))
        program = r'''
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = process.argv[1];
const source = fs.readFileSync(path.join(root, "script.js"), "utf8");
const before = vm.createContext({});
const legacyEnd = source.indexOf("// Daily batches are append-only;");
vm.runInContext(source.slice(0, legacyEnd) + "\nglobalThis.result = baseQuotes;", before);
const status = { hidden: true, textContent: "" };
const after = vm.createContext({ window: {}, document: { querySelector: () => status }, URL });
vm.runInContext(fs.readFileSync(path.join(root, "daily-quotes.js"), "utf8"), after);
vm.runInContext(source.slice(0, source.indexOf("let userQuotes =")) + "\nglobalThis.result = baseQuotes;", after);
const oldNotes = JSON.stringify(before.result);
if (oldNotes !== JSON.stringify(after.result.slice(0, before.result.length))) throw Error("Existing notes, IDs or order changed");
if (after.result.length !== before.result.length + 10) throw Error("Batch was not appended exactly once");
if (after.result.slice(-10).some(note => "nl" in note)) throw Error("New notes unexpectedly have Dutch");
vm.runInContext(source.slice(source.indexOf("function escapeHtml("), source.indexOf("function groupForQuote(")), after);
vm.runInContext(source.slice(source.indexOf("function safeSourceUrl("), source.indexOf("function artNoteKey(")), after);
vm.runInContext("globalThis.rendered = sourceNotes(baseQuotes[baseQuotes.length - 1]);", after);
if (after.rendered.includes("undefined") || !after.rendered.includes('Source: ') || after.rendered.includes('<details')) throw Error("Inline source note rendering failed");
if (status.hidden || !status.textContent.includes("2026-10-24") || !status.textContent.includes("10")) throw Error("Latest update is absent");
process.stdout.write(JSON.stringify({ legacy: before.result.length, appended: 10, oldNotesPreserved: true }));
'''
        run = subprocess.run([NODE, "-e", program, str(self.root)], text=True, capture_output=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertTrue(json.loads(run.stdout)["oldNotesPreserved"])


if __name__ == "__main__":
    unittest.main()
