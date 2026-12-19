#!/usr/bin/env python3
"""Validate and import complete daily quote batches, without network access."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import date
import fcntl
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import unicodedata
from urllib.parse import urlsplit


TIMEZONE = "Europe/Amsterdam"
COUNT = 10
# The daily agent and its draft helper may only assign the eight public themes.
READING_THEMES = {
    "Logic & Judgment", "Strategy & Power", "Self & Growth", "Relationships",
    "Time & Loss", "Attention & Nature", "Reading & Creativity", "Freedom & Justice",
}
CATEGORIES = READING_THEMES
# Older labels are allowed when reading or replaying existing immutable history.
LAST_LEGACY_BATCH = "2026-12-19"
ARCHIVED_CATEGORIES = READING_THEMES | {
    "Wisdom", "Self", "Growth", "Life", "Relationships", "Reading", "Others",
    "Attention", "Uncertainty", "Time", "Nature", "Creativity",
}
NOTE_FIELDS = {"id", "zh", "en", "category", "source", "reference"}
REFERENCE_FIELDS = (
    "author", "work", "date", "locator", "url", "sourceType", "originalLanguage",
    "chineseStatus", "englishStatus", "originalText", "context", "question", "verification",
)
BILINGUAL_FIELDS = ("authorZh", "workZh", "dateZh")
BATCH_FIELDS = {"schema_version", "date", "timezone", "expected_count", "notes"}
PAIR_FIELDS = {"id", "name", "nameZh", "title", "zh", "comparison", "comparisonZh",
               "metaphor", "metaphorZh", "modern", "modernZh", "ask", "askzh", "east", "west"}
PASSAGE_FIELDS = {"author", "authorZh", "work", "workZh", "date", "dateZh", "locator",
                  "locatorZh", "originalLanguage", "version", "versionZh", "url",
                  "en", "zh", "context", "zhContext", "verification"}
HAN = re.compile(r"[\u3400-\u9fff\uf900-\ufaff\U00020000-\U000323af]")
ROOT = Path(__file__).resolve().parent.parent


class ValidationError(ValueError):
    pass


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValidationError(message)


def text_field(value: object, label: str, limit: int = 6000) -> str:
    require(isinstance(value, str) and bool(value.strip()), f"{label}: nonempty text required")
    value = value.strip()
    require(len(value) <= limit, f"{label}: exceeds {limit} characters")
    require(value.casefold() not in {"todo", "tbd", "待核实", "待补充", "unknown"},
            f"{label}: placeholder is not a completed reference")
    return value


def source_url(value: object, label: str) -> str:
    value = text_field(value, label, 3000)
    parts = urlsplit(value)
    require(parts.scheme in {"http", "https"} and bool(parts.hostname)
            and not parts.username and not parts.password,
            f"{label}: an HTTP(S) source URL without credentials is required")
    return value


def validate_pair(raw: object, day: str) -> dict:
    """A dated comparison has two separately sourced passages and two complete readings."""
    label = f"pair-{day}"
    require(isinstance(raw, dict) and set(raw) == PAIR_FIELDS, f"{label}: one complete pair required")
    require(raw["id"] == label, f"{label}: wrong pair ID")

    def field(key, value, path):
        if key == "url":
            return source_url(value, path)
        text = text_field(value, path)
        if key in {"id", "verification"}:
            return text
        if key in {"zh", "askzh", "zhContext"} or key.endswith("Zh"):
            require(HAN.search(text) or (key in {"dateZh", "locatorZh"} and text[0].isdigit()),
                    f"{path}: Chinese text required")
        else:
            require(not HAN.search(text) and (key in {"date", "locator"} or re.search("[A-Za-z]", text)),
                    f"{path}: English text required")
        return text

    pair = {k: field(k, v, f"{label}.{k}") for k, v in raw.items() if k not in ("east", "west")}
    for side in ("east", "west"):
        passage = raw[side]
        require(isinstance(passage, dict) and set(passage) == PASSAGE_FIELDS,
                f"{label}.{side}: incomplete source or unexpected fields")
        pair[side] = {k: field(k, v, f"{label}.{side}.{k}") for k, v in passage.items()}
    for key in ("author", "work", "url", "en", "zh"):
        require(normalize_quote(pair["east"][key]) != normalize_quote(pair["west"][key]),
                f"{label}: the two readings need distinct {key} values")
    return pair


def validate_bilingual_note(note: dict, label: str = "note") -> None:
    """Validate visible copy when saving partial drafts and importing new issues."""
    reference = note["reference"]
    for key in ("en", "source", "author", "work", "date"):
        value = text_field((note if key in {"en", "source"} else reference).get(key), f"{label}.{key}")
        require(not HAN.search(value) and (key == "date" or re.search("[A-Za-z]", value)),
                f"{label}.{key}: English text required")
    for key in ("zh", *BILINGUAL_FIELDS):
        value = text_field((note if key == "zh" else reference).get(key), f"{label}.{key}")
        require(HAN.search(value) or (key == "dateZh" and re.fullmatch(r"[\d .–—/-]+", value)),
                f"{label}.{key}: Chinese text required")


def validate_batch(raw: object, label: str = "batch", *, archived: bool = False) -> dict:
    require(isinstance(raw, dict), f"{label}: JSON object required")
    require(set(raw) in (BATCH_FIELDS, BATCH_FIELDS | {"pair"}), f"{label}: invalid batch fields")
    require(type(raw["schema_version"]) is int and raw["schema_version"] == 1,
            f"{label}: schema_version must be 1")
    require(isinstance(raw["date"], str), f"{label}: date must be YYYY-MM-DD")
    try:
        batch_date = date.fromisoformat(raw["date"]).isoformat()
    except ValueError as exc:
        raise ValidationError(f"{label}: invalid date") from exc
    require(batch_date == raw["date"], f"{label}: date must be YYYY-MM-DD")
    require(("pair" in raw) == (batch_date > LAST_LEGACY_BATCH),
            f"{label}: one dated East & West pair required after {LAST_LEGACY_BATCH} only")
    require(raw["timezone"] == TIMEZONE, f"{label}: timezone must be {TIMEZONE}")
    require(type(raw["expected_count"]) is int and raw["expected_count"] == COUNT,
            f"{label}: expected_count must be {COUNT}")
    notes = raw["notes"]
    require(isinstance(notes, list) and len(notes) == COUNT,
            f"{label}: a complete batch must contain exactly {COUNT} notes")
    categories = ARCHIVED_CATEGORIES if archived and batch_date <= LAST_LEGACY_BATCH else READING_THEMES
    fields = REFERENCE_FIELDS + (BILINGUAL_FIELDS if batch_date > LAST_LEGACY_BATCH else ())
    clean_notes = []
    for index, note in enumerate(notes, 1):
        note_label = f"{label}.notes[{index}]"
        require(isinstance(note, dict) and set(note) == NOTE_FIELDS,
                f"{note_label}: expected fields {sorted(NOTE_FIELDS)}; new notes are Chinese and English only")
        expected_id = f"daily-{batch_date}-{index:02d}"
        require(note["id"] == expected_id, f"{note_label}: id must be {expected_id}")
        require(isinstance(note["category"], str) and note["category"] in categories,
                f"{note_label}: choose one topic from {', '.join(sorted(categories))}")
        reference = note["reference"]
        require(isinstance(reference, dict), f"{note_label}.reference: object required")
        require(set(reference) <= set(fields) | {"additionalSources"}
                and set(fields) <= set(reference),
                f"{note_label}.reference: required fields are {list(fields)}; no Dutch fields")
        if batch_date > LAST_LEGACY_BATCH:
            validate_bilingual_note(note, note_label)
        clean_reference = {
            key: source_url(reference[key], f"{note_label}.reference.{key}") if key == "url"
            else text_field(reference[key], f"{note_label}.reference.{key}")
            for key in fields
        }
        extra_sources = reference.get("additionalSources", [])
        require(isinstance(extra_sources, list) and len(extra_sources) <= 10,
                f"{note_label}.reference.additionalSources: list of at most 10 sources required")
        clean_extra = []
        for extra in extra_sources:
            require(isinstance(extra, dict) and set(extra) == {"label", "url"},
                    f"{note_label}.reference.additionalSources: each source needs label and url")
            clean_extra.append({
                "label": text_field(extra["label"], "additional source label", 1000),
                "url": source_url(extra["url"], "additional source URL"),
            })
        clean_reference["additionalSources"] = clean_extra
        clean_notes.append({
            "id": expected_id,
            "zh": text_field(note["zh"], f"{note_label}.zh", 1600),
            "en": text_field(note["en"], f"{note_label}.en", 1600),
            "category": note["category"],
            "source": text_field(note["source"], f"{note_label}.source", 1000),
            "reference": clean_reference,
        })
    result = {"schema_version": 1, "date": batch_date, "timezone": TIMEZONE,
              "expected_count": COUNT, "notes": clean_notes}
    if "pair" in raw:
        result["pair"] = validate_pair(raw["pair"], batch_date)
    return result


def read_json(path: Path) -> object:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ValidationError(f"Cannot read JSON {path}: {exc}") from exc


def javascript_array(source: str, name: str) -> list:
    """Read data literals, not JavaScript code; accept existing unquoted object keys."""
    match = re.search(r"^const\s+" + re.escape(name) + r"\s*=\s*\[", source, re.MULTILINE)
    require(match is not None, f"Cannot locate legacy array {name}; stop rather than assume no history")
    position = match.end() - 1
    depth = 0
    output = []
    decoder = json.JSONDecoder()
    while position < len(source):
        char = source[position]
        if char == '"':
            try:
                _, end = decoder.raw_decode(source, position)
            except ValueError as exc:
                raise ValidationError(f"Cannot parse string in {name}") from exc
            output.append(source[position:end])
            position = end
            continue
        if source.startswith("//", position):
            end = source.find("\n", position)
            position = len(source) if end < 0 else end
            continue
        if source.startswith("/*", position):
            end = source.find("*/", position + 2)
            require(end >= 0, f"Unclosed comment in {name}")
            position = end + 2
            continue
        identifier = re.match(r"[A-Za-z_$][A-Za-z0-9_$]*", source[position:])
        if identifier:
            word = identifier.group()
            end = position + len(word)
            following = source[end:].lstrip()
            output.append(json.dumps(word) if following.startswith(":") else word)
            position = end
            continue
        output.append(char)
        if char in "[{":
            depth += 1
        elif char in "]}":
            depth -= 1
            if depth == 0:
                try:
                    result = json.loads("".join(output))
                except ValueError as exc:
                    raise ValidationError(f"Cannot parse legacy data {name}: {exc}") from exc
                require(isinstance(result, list), f"Legacy {name} must be an array")
                return result
        position += 1
    raise ValidationError(f"Unclosed legacy array {name}")


def legacy_notes(root: Path) -> list[dict]:
    source = (root / "script.js").read_text(encoding="utf-8")
    base = javascript_array(source, "baseQuotes")
    sourced = javascript_array(source, "sourcedNotes")
    require(all(isinstance(note, dict) for note in base + sourced), "Unexpected legacy note format")
    notes = [{**note, "id": f"base-{index}"} for index, note in enumerate(base)] + sourced
    for i, section in enumerate(javascript_array(source, "artOfWarSections")):
        for j, note in enumerate(section["notes"]):
            notes.append({"id": f"art-{i}-{j}", "en": note["en"], "zh": note["zh"], "source": "The Art of War"})
    dao = root / "daodejing.js"
    if dao.is_file():
        for section in javascript_array(dao.read_text(encoding="utf-8"), "daoDeJingSections"):
            for note in section["notes"]:
                notes.append({"id": f"dao-chapter-{note['chapter']}", "en": note["en"], "zh": note["zh"],
                              "source": "Tao Te Ching"})
    else:
        require(not (root / "reading-pairs.js").exists(), "Missing Tao Te Ching collection")
    audit = root / "data" / "source-audit.json"
    if audit.is_file():
        records = read_json(audit)["records"]
        for note in notes:
            corrected = records.get(note["id"], {}).get("correctedEnglish")
            if corrected:
                note["correctedEnglish"] = corrected
    return notes


def reading_notes(root: Path) -> list[dict]:
    """Include the book excerpts in duplicate checks without altering daily output."""
    path = root / "library-data.js"
    if not path.exists():
        require(not (root / "reading.js").exists(), "Missing reading library")
        return []
    raw = path.read_text(encoding="utf-8").strip()
    prefix = "window.MGL_LIBRARY = "
    require(raw.startswith(prefix) and raw.endswith(";"), "Invalid reading library")
    data = json.loads(raw[len(prefix):-1])
    require(set(data["labels"].values()) == READING_THEMES, "Reading themes are out of sync")
    notes = []
    for entry in data["entries"]:
        book = data["books"][entry["book"]]
        notes.append({
            "id": entry["id"], "zh": entry["zh"], "en": entry["en"],
            "source": f'{book["by"]} · {book["name"]} · {book["when"]}',
            "reference": {"author": book["by"], "work": book["name"], "date": book["when"],
                          "locator": entry["locator"], "url": entry["url"], "edition": book["version"]},
        })
    return notes


def pair_texts(pair: dict) -> list[dict]:
    # Check titles and excerpts against history without counting them as regular quotes.
    return [{"id": pair["id"], "en": pair["title"], "zh": pair["zh"]}] + [
        {"id": pair["id"] + "-" + side, "en": pair[side]["en"], "zh": pair[side]["zh"],
         "source": pair[side]["author"] + " · " + pair[side]["work"]} for side in ("east", "west")]


def comparison_baseline(root: Path) -> list[dict]:
    path = root / "pair-guide.js"
    if not path.is_file():
        require(not (root / "reading-pairs.js").exists(), "Missing comparison guide")
        return []
    raw = path.read_text(encoding="utf-8").strip()
    prefix = "window.MGL_PAIR_GUIDE = "
    require(raw.startswith(prefix) and raw.endswith(";"), "Invalid comparison guide")
    launch = validate_pair(json.loads(raw[len(prefix):-1])["launch"], LAST_LEGACY_BATCH)
    data = (root / "library-data.js").read_text(encoding="utf-8").strip()
    original = json.loads(data[len("window.MGL_LIBRARY = "):-1])["pairs"]
    # The original sides already exist in legacy_notes and reading_notes.
    return [{"id": "pair-" + p["slug"], "en": p["title"], "zh": p["zh"]}
            for p in original] + pair_texts(launch)


def normalize_quote(value: str) -> str:
    return "".join(char for char in unicodedata.normalize("NFKC", value).casefold()
                   if unicodedata.category(char)[0] in {"L", "N"})


def quote_texts(note: dict) -> set[str]:
    values = [note.get("zh", ""), note.get("en", ""), note.get("correctedEnglish", ""),
              note.get("reference", {}).get("originalText", "")]
    return {normalize_quote(value) for value in values if isinstance(value, str) and value.strip()}


def validate_unique(legacy: list[dict], batches: list[dict]) -> None:
    fingerprints = {}
    ids = set()
    for note in legacy:
        ids.add(note["id"])
        for value in quote_texts(note):
            fingerprints.setdefault(value, note["id"])
    for batch in sorted(batches, key=lambda item: item["date"]):
        for note in batch["notes"] + (pair_texts(batch["pair"]) if "pair" in batch else []):
            require(note["id"] not in ids, f"Duplicate note ID: {note['id']}")
            texts = quote_texts(note)
            for value in texts:
                require(value not in fingerprints,
                        f"{note['id']}: quote or translation duplicates {fingerprints.get(value)}")
                # Flag nearly identical excerpts with only a short prefix/suffix changed.
                for existing, previous_id in fingerprints.items():
                    short, long = sorted((value, existing), key=len)
                    require(not (len(short) >= 24 and len(short) / len(long) >= 0.80 and short in long),
                            f"{note['id']}: overlapping excerpt with {previous_id}; choose another passage")
            ids.add(note["id"])
            for value in texts:
                fingerprints[value] = note["id"]


def read_batches(root: Path) -> list[dict]:
    batches = []
    for path in sorted((root / "data" / "quote-batches").glob("*.json")):
        batch = validate_batch(read_json(path), str(path), archived=True)
        require(path.name == batch["date"] + ".json", f"{path}: filename must match the batch date")
        batches.append(batch)
    return batches


def daily_script(batches: list[dict]) -> str:
    ordered = sorted(batches, key=lambda item: item["date"])
    notes = [note for batch in ordered for note in batch["notes"]]
    payload = {
        "schema_version": 1,
        "timezone": TIMEZONE,
        "updated_on": ordered[-1]["date"] if ordered else None,
        "latest_count": len(ordered[-1]["notes"]) if ordered else 0,
        "total_count": len(notes),
        "batches": [{"date": batch["date"], "count": len(batch["notes"])} for batch in ordered],
        "notes": notes,
    }
    pairs = [batch["pair"] for batch in ordered if "pair" in batch]
    if pairs:
        payload["pairs"] = pairs
    encoded = json.dumps(payload, ensure_ascii=False, indent=2)
    encoded = encoded.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return ("// Generated by tools/import_daily_quotes.py; edit complete data/quote-batches files instead.\n"
            + "window.MINIGROW_DAILY_QUOTES = " + encoded + ";\n")


def atomic_write(path: Path, content: str) -> bool:
    if path.exists() and path.read_text(encoding="utf-8") == content:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temporary, 0o644)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)
    return True


@contextmanager
def import_lock(root: Path):
    lock_path = root / "data" / ".daily-quotes.lock"
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a", encoding="utf-8") as handle:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def catalog(root: Path) -> dict:
    legacy = legacy_notes(root)
    readings = reading_notes(root)
    batches = read_batches(root)
    comparisons = comparison_baseline(root)
    validate_unique(legacy + readings + comparisons, batches)
    all_notes = legacy + [note for batch in batches for note in batch["notes"]] + readings
    return {
        "timezone": TIMEZONE,
        "completed_dates": [batch["date"] for batch in batches],
        "legacy_count": len(legacy),
        "reading_count": len(readings),
        "daily_count": sum(len(batch["notes"]) for batch in batches),
        "comparison_texts": comparisons + [item for b in batches if "pair" in b for item in pair_texts(b["pair"])],
        "notes": [{"id": note["id"], "zh": note.get("zh", ""), "en": note.get("en", ""),
                   **({"correctedEnglish": note["correctedEnglish"]} if "correctedEnglish" in note else {}),
                   "source": note.get("source", ""), "reference": note.get("reference", {})}
                  for note in all_notes],
    }


def process(root: Path, input_path: Path | None = None, *, check: bool = False,
            rebuild: bool = False) -> dict:
    legacy = legacy_notes(root) + reading_notes(root) + comparison_baseline(root)
    batches = read_batches(root)
    validate_unique(legacy, batches)
    candidate = existing = None
    if input_path:
        raw = read_json(input_path)
        if isinstance(raw, dict):
            existing = next((batch for batch in batches if batch["date"] == raw.get("date")), None)
        candidate = validate_batch(raw, str(input_path), archived=existing is not None)
    if existing:
        require(existing == candidate,
                f"{candidate['date']}: completed batch is immutable; do not replace it or add another 10")
    elif candidate:
        batches.append(candidate)
        validate_unique(legacy, batches)
    expected_script = daily_script(batches)
    output_path = root / "daily-quotes.js"
    if check:
        if not candidate:
            require(output_path.exists() and output_path.read_text(encoding="utf-8") == expected_script,
                    "daily-quotes.js does not match validated batches; run --rebuild")
        return {"status": "valid", "candidate_date": candidate["date"] if candidate else None,
                "batch_count": len(batches), "daily_count": len(batches) * COUNT}
    require(candidate is not None or rebuild, "Choose --input, --check, --list, or --rebuild")
    # Each file is atomically replaced. If interrupted between files, the saved batch is
    # authoritative: rerun the same input or --rebuild, then validate before committing.
    if candidate and not existing:
        atomic_write(root / "data" / "quote-batches" / f"{candidate['date']}.json",
                     json.dumps(candidate, ensure_ascii=False, indent=2) + "\n")
    generated = atomic_write(output_path, expected_script)
    return {"status": "imported" if candidate and not existing else "rebuilt" if generated else "unchanged",
            "date": candidate["date"] if candidate else None,
            "batch_count": len(batches), "daily_count": len(batches) * COUNT}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT, help="Repository root (default: this script's parent)")
    parser.add_argument("--input", type=Path, help="Candidate JSON; import a complete date batch")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Validate stored files, or dry-run --input")
    mode.add_argument("--list", action="store_true", help="Print legacy and daily notes for research and deduplication")
    mode.add_argument("--rebuild", action="store_true", help="Regenerate JavaScript from validated saved batches")
    args = parser.parse_args(argv)
    if args.input and (args.list or args.rebuild):
        parser.error("--input can be combined with --check only")
    try:
        root = args.root.resolve()
        if args.list:
            result = catalog(root)
        elif args.check or not (args.input or args.rebuild):
            result = process(root, args.input, check=True)
        else:
            with import_lock(root):
                result = process(root, args.input, rebuild=args.rebuild)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (ValidationError, OSError, TypeError) as exc:
        print(f"Daily quotes validation failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
