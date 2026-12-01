"""Build static D3 data from the original or corrected ASSISTments CSV."""

import argparse
import csv
import hashlib
import json
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DEMO_CLASSES = {"12340", "12438", "12542", "13241", "13804"}
FIELDS = ["order", "classId", "student", "problem", "correct", "action", "hints", "attempts"]
SOURCE_FIELDS = ["order_id", "student_class_id", "user_id", "problem_id", "correct",
                 "first_action", "hint_count", "attempt_count"]


def build(source, demo, target):
    records, names = {}, {}
    with (ROOT / "data" / "skill-catalog.json").open(encoding="utf-8") as stream:
        known_names = {int(tag["skillId"]): tag["name"] for tag in json.load(stream)
                       if tag["skillId"] and tag["name"]}
    with source.open(encoding="utf-8-sig", errors="surrogateescape", newline="") as stream:
        for row in csv.DictReader(stream):
            if row["original"] != "1" or row["tutor_mode"] != "tutor":
                continue
            if demo and row["student_class_id"] not in DEMO_CLASSES:
                continue
            values = [int(row[key]) for key in SOURCE_FIELDS]
            order = values[0]
            if order not in records:
                records[order] = values + [set()]
            elif records[order][:-1] != values:
                raise ValueError(f"Inconsistent fields for order {order}")
            skill_text = row["skill_id"].strip()
            if skill_text and skill_text != "NA":
                parts = skill_text.split("_")
                for part in parts:
                    skill = int(part)
                    records[order][-1].add(skill)
                    if skill in known_names:
                        names[skill] = known_names[skill]
                if len(parts) == 1 and row["skill_name"] not in ("", "NA") and skill not in names:
                    names[skill] = row["skill_name"]
    if not records:
        raise ValueError("No eligible main-problem tutor records for this scope.")
    rows = [records[k] for k in sorted(records)]
    for record in rows:
        record[-1] = sorted(record[-1])
    payload = {"schema": 1, "scope": "demo" if demo else "full", "columns": FIELDS + ["skills"],
               "skillNames": names, "rows": rows}
    encoded = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    payload["version"] = hashlib.sha256(encoded).hexdigest()[:16]
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, mode="w", encoding="utf-8",
                                     delete=False, suffix=".tmp") as stream:
        temp = Path(stream.name)
        try:
            json.dump(payload, stream, separators=(",", ":"), sort_keys=True)
        except BaseException:
            stream.close()
            temp.unlink(missing_ok=True)
            raise
    temp.replace(target)
    print(f"{target.name}: {len(rows):,} records, {target.stat().st_size:,} bytes, version {payload['version']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "skill_builder_data.csv")
    parser.add_argument("--demo", action="store_true", help="Export the five classroom case study")
    args = parser.parse_args()
    build(args.source, args.demo, ROOT / "data" / ("demo.json" if args.demo else "full.json"))
