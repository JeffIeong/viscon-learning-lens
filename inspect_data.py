"""Inspect the local, row-expanded ASSISTments CSV. Output is UTF-8 JSON."""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path


DEFAULT_SOURCE = Path(__file__).with_name("skill_builder_data.csv")


def catalog(rows):
    names = {}
    records = defaultdict(set)
    students = defaultdict(set)
    classes = defaultdict(set)
    for row in rows:
        skill = row["skill_id"]
        name = row["skill_name"]
        if name:
            if skill in names and names[skill] != name:
                raise ValueError(f"Conflicting names for skill {skill}")
            names[skill] = name
        records[skill].add(row["order_id"])
        students[skill].add(row["user_id"])
        classes[skill].add(row["student_class_id"])

    return [
        {
            "skillId": skill or None,
            "name": names.get(skill),
            "recordCount": len(records[skill]),
            "studentCount": len(students[skill]),
            "classCount": len(classes[skill]),
        }
        for skill in sorted(records, key=lambda value: int(value) if value else -1)
    ]


def event(rows, order_id):
    result = None
    skills = set()
    for row in rows:
        if row["order_id"] != order_id:
            continue
        current = {
            "orderId": order_id,
            "studentId": row["user_id"],
            "classId": row["student_class_id"],
            "problemId": row["problem_id"],
            "original": int(row["original"]),
            "tutorMode": row["tutor_mode"],
            "firstAction": int(row["first_action"]) if row["first_action"] else None,
            "correct": int(row["correct"]) if row["correct"] else None,
            "attemptCount": int(row["attempt_count"]) if row["attempt_count"] else None,
            "hintCount": int(row["hint_count"]) if row["hint_count"] else None,
        }
        if result is not None and current != result:
            raise ValueError(f"Conflicting event data for order {order_id}")
        result = current
        if row["skill_id"]:
            skills.add(row["skill_id"])
    if result is None:
        raise ValueError(f"No record found for order {order_id}")
    result["skillIds"] = sorted(skills, key=int)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE,
                        help="Path to the original row-expanded CSV")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("catalog", help="List skill tags and distinct coverage counts")
    query = commands.add_parser("event", help="Look up one event and all its skill IDs")
    query.add_argument("order_id")
    args = parser.parse_args()
    with args.source.open(encoding="utf-8-sig", errors="surrogateescape", newline="") as stream:
        rows = csv.DictReader(stream)
        try:
            result = catalog(rows) if args.command == "catalog" else event(rows, args.order_id)
        except ValueError as exc:
            parser.exit(1, f"{exc}\n")
    print(json.dumps(result, indent=2, ensure_ascii=True))


if __name__ == "__main__":
    main()
