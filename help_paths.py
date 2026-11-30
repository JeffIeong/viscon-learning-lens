"""Find cross-class difficulties and follow students to their next same-skill problem."""

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import NamedTuple


class Event(NamedTuple):
    order: int
    student: str
    classroom: str
    problem: str
    correct: int
    first_action: int
    hints: int
    attempts: int


def read_events(source, classes, skill=None):
    with source.open(encoding="utf-8-sig", errors="surrogateescape", newline="") as stream:
        for row in csv.DictReader(stream):
            if row["original"] != "1" or row["tutor_mode"] != "tutor":
                continue
            if classes and row["student_class_id"] not in classes:
                continue
            if skill is not None and row["skill_id"] != skill:
                continue
            yield Event(int(row["order_id"]), row["user_id"], row["student_class_id"],
                        row["problem_id"], int(row["correct"]), int(row["first_action"]),
                        int(row["hint_count"]), int(row["attempt_count"]))


def common(events, min_students, min_share, limit):
    first = {}
    for event in events:
        key = (event.classroom, event.student, event.problem)
        if key not in first or event.order < first[key].order:
            first[key] = event
    counts = defaultdict(Counter)
    affected = defaultdict(set)
    for event in first.values():
        key = (event.problem, event.classroom)
        counts[key][event.correct] += 1
        if event.correct == 0:
            affected[key].add(event.student)

    eligible = Counter()
    qualifying = defaultdict(list)
    students = defaultdict(set)
    for (problem, classroom), outcomes in counts.items():
        participants = sum(outcomes.values())
        if participants < min_students:
            continue
        eligible[problem] += 1
        if outcomes[0] / participants >= min_share:
            qualifying[problem].append({"classId": classroom, "affected": outcomes[0],
                                        "participants": participants})
            students[problem].update(affected[problem, classroom])
    ranked = sorted((p for p in qualifying if len(qualifying[p]) >= 2),
                    key=lambda p: (-len(qualifying[p]), -len(students[p]), int(p)))
    return [{"problemId": p, "qualifyingClasses": len(qualifying[p]),
             "eligibleClasses": eligible[p], "affectedStudentsInQualifyingClasses": len(students[p]),
             "classes": sorted(qualifying[p], key=lambda c: c["classId"])}
            for p in ranked[:limit]]


def action_group(event):
    if event.correct == 1:
        return "firstCorrect"
    if event.first_action == 1:
        return "hintFirst"
    if event.first_action == 2:
        return "stepsFirst"
    if event.hints > 0:
        return "incorrectThenHint"
    if event.attempts >= 2:
        return "multipleAttemptsNoHint"
    return "otherFirstIncorrect"


def follow(events, problem):
    by_class_student = defaultdict(dict)
    anchors = {}
    for event in events:
        by_class_student[event.classroom, event.student][event.order] = event
        if event.problem == problem:
            previous = anchors.get(event.student)
            if previous is None or event.order < previous.order:
                anchors[event.student] = event

    groups = defaultdict(Counter)
    targets = defaultdict(Counter)
    evidence = []
    for anchor in sorted(anchors.values()):
        history = by_class_student[anchor.classroom, anchor.student].values()
        after = min((e for e in history if e.order > anchor.order and e.problem != problem),
                    key=lambda e: e.order, default=None)
        group = action_group(anchor)
        groups[group]["students"] += 1
        if after:
            groups[group]["observed"] += 1
            groups[group]["firstCorrect"] += after.correct
            counts = targets[after.problem, group]
            counts["observed"] += 1
            counts["firstCorrect"] += after.correct
        evidence.append({"classId": anchor.classroom, "studentId": anchor.student,
                         "group": group, "anchorOrderId": str(anchor.order),
                         "nextOrderId": str(after.order) if after else None,
                         "nextProblemId": after.problem if after else None,
                         "nextCorrect": after.correct if after else None})

    return {"groups": [{"group": group, "students": v["students"], "observed": v["observed"],
                        "firstCorrect": v["firstCorrect"], "unobserved": v["students"] - v["observed"]}
                       for group, v in sorted(groups.items())],
            "targets": [{"problemId": p, "group": g, **v} for (p, g), v in sorted(targets.items())],
            "evidence": evidence}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path(__file__).with_name("skill_builder_data.csv"))
    commands = parser.add_subparsers(dest="command", required=True)
    rank = commands.add_parser("common", help="Rank problems by number of qualifying classes")
    rank.add_argument("--min-students", type=int, default=10)
    rank.add_argument("--min-share", type=float, default=0.4)
    rank.add_argument("--limit", type=int, default=20)
    trace = commands.add_parser("follow", help="Follow the same students within the selected skill")
    trace.add_argument("problem")
    trace.add_argument("skill")
    for command in (rank, trace):
        command.add_argument("--classes", nargs="+", default=[])
    args = parser.parse_args()
    classes = set(args.classes)
    if args.command == "common":
        if args.min_students < 1 or not 0 < args.min_share <= 1 or args.limit < 1:
            parser.error("Use min-students >= 1, 0 < min-share <= 1, and limit >= 1.")
        result = {"minStudents": args.min_students, "minShare": args.min_share,
                  "problems": common(read_events(args.source, classes), args.min_students,
                                     args.min_share, args.limit)}
    else:
        result = {"problemId": args.problem, "skillId": args.skill,
                  **follow(read_events(args.source, classes, args.skill), args.problem)}
    result["classFilter"] = sorted(classes)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
