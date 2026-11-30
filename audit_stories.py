"""Reproduce the story discussion from the bundled demo, using only Python stdlib."""

import argparse
from collections import Counter, defaultdict
from itertools import combinations
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent
CLASSES = [12340, 12438, 12542, 13241, 13804]
SKILL = 47
FIELDS = ["order", "classId", "student", "problem", "correct", "action", "hints", "attempts", "skills"]


def group(event):
    if event["correct"]:
        return "firstCorrect"
    if event["action"] == 1:
        return "hintFirst"
    if event["action"] == 2:
        return "stepsFirst"
    if event["hints"]:
        return "incorrectThenHint"
    return "multipleAttemptsNoHint" if event["attempts"] >= 2 else "otherFirstIncorrect"


def summarize(paths):
    complete = [p for p in paths if len(p) == 4]
    return {
        "students": len(paths),
        "observedByStep": [sum(len(p) > i for p in paths) for i in range(4)],
        "firstCorrectByStep": [sum(len(p) > i and p[i]["correct"] == 1 for p in paths) for i in range(4)],
        "followPatterns": dict(sorted(Counter(
            "".join(str(e["correct"]) for e in p[1:]).ljust(3, "?") for p in paths
        ).items())),
        "completeThreeFollowups": len(complete),
        "allThreeFirstCorrect": sum(all(e["correct"] for e in p[1:]) for p in complete),
        "completeWithAtLeastTwoDistinctAffectedFollowupProblems": sum(
            len({e["problem"] for e in p[1:] if not e["correct"]}) >= 2 for p in complete
        ),
    }


def audit(source):
    data = json.loads(source.read_text(encoding="utf-8"))
    if data["schema"] != 1:
        raise ValueError("Expected build_data.py schema 1")
    rows = sorted((dict(zip(FIELDS, r)) for r in data["rows"]), key=lambda e: e["order"])
    rows = [e for e in rows if e["classId"] in CLASSES and SKILL in e["skills"]]
    histories = defaultdict(list)
    for e in rows:
        histories[e["classId"], e["student"]].append(e)

    def paths_from(problem):
        anchors = {}
        for e in rows:
            if e["problem"] == problem:
                anchors.setdefault(e["student"], e)
        paths = []
        for a in anchors.values():
            path = [a]
            for e in histories[a["classId"], a["student"]]:
                if e["order"] > a["order"] and e["problem"] != path[-1]["problem"]:
                    path.append(e)
                if len(path) == 4:
                    break
            paths.append(path)
        return paths

    def class_counts(problem):
        cells = {c: {} for c in CLASSES}
        for e in rows:
            if e["problem"] == problem:
                cells[e["classId"]].setdefault(e["student"], e)
        return [{
            "classId": c,
            "participants": len(students),
            "affected": sum(not e["correct"] for e in students.values()),
        } for c, students in cells.items()]

    paths = paths_from(61117)
    hint_paths = [p for p in paths if group(p[0]) == "incorrectThenHint"]
    next_correct = [p for p in hint_paths if len(p) > 1 and p[1]["correct"]]
    selected_target = [p for p in hint_paths if len(p) > 1 and p[1]["problem"] == 61103]
    targets = [p for p in paths if len(p) > 1 and p[1]["problem"] == 61103]
    complete_affected = [p for p in paths if not p[0]["correct"] and len(p) == 4]
    follow_problem_students = defaultdict(set)
    follow_problem_affected = defaultdict(set)
    affected_pairs = Counter()
    for p in complete_affected:
        for e in p[1:]:
            follow_problem_students[e["problem"]].add(e["student"])
            if not e["correct"]:
                follow_problem_affected[e["problem"]].add(e["student"])
        affected_pairs.update(combinations(sorted({e["problem"] for e in p[1:] if not e["correct"]}), 2))
    comparisons = []
    for problem in [61117, 61116, 61100]:
        candidates = paths_from(problem)
        cohort = [p for p in candidates if group(p[0]) == "incorrectThenHint"]
        cells = class_counts(problem)
        eligible = [c for c in cells if c["participants"] >= 10]
        qualifying = [c for c in eligible if c["affected"] / c["participants"] >= 0.4]
        comparisons.append({
            "problem": problem, "classes": cells,
            "eligibleClasses": len(eligible), "qualifyingClasses": len(qualifying),
            "uniqueAnchors": len(candidates),
            "uniqueAffectedAnchors": sum(not p[0]["correct"] for p in candidates),
            "incorrectThenHint": summarize(cohort),
        })
    return {
        "source": source.name, "dataVersion": data["version"],
        "classes": CLASSES, "skill": SKILL, "anchor": 61117,
        "method": {
            "scope": "tutor main problems, as exported by build_data.py",
            "anchor": "earliest selected anchor per student across selected classes",
            "follow": "same anchor class and skill; skip consecutive equal problem IDs; up to three followups",
            "pattern": "1=first correct, 0=not first correct including help first, ?=unobserved",
            "screening": {"minStudentsPerClass": 10, "minAffectedShare": 0.4},
        },
        "allAnchors": summarize(paths),
        "initialAffected": summarize([p for p in paths if not p[0]["correct"]]),
        "incorrectThenHint": summarize(hint_paths),
        "incorrectThenHintAndNextFirstCorrect": summarize(next_correct),
        "distinctNextProblems": len({p[1]["problem"] for p in paths if len(p) > 1}),
        "target61103": {"all": summarize(targets), "incorrectThenHint": summarize(selected_target)},
        "difficultyLocation": {
            "cohort": "initial affected students with three observed followups",
            "students": len(complete_affected),
            "withAffectedFollowup": sum(any(not e["correct"] for e in p[1:]) for p in complete_affected),
            "distinctAffectedFollowupProblems": sum(bool(ids) for ids in follow_problem_affected.values()),
            "maxStudentsSharingAffectedFollowupPair": max(affected_pairs.values(), default=0),
            "pathsReturningToEarlierProblem": sum(len({e["problem"] for e in p}) < len(p) for p in paths),
            "followProblems": [{
                "problem": problem, "encountered": len(students),
                "affected": len(follow_problem_affected.get(problem, set())),
            } for problem, students in sorted(follow_problem_students.items())],
        },
        "anchorComparisons": comparisons,
        "individualEvidence": [p for p in paths if p[0]["student"] in [79481, 80228, 81896]],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "web/data/demo.json")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    result = json.dumps(audit(args.source), ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.write_text(result, encoding="utf-8")
    else:
        print(result, end="")
