// Verify cohort semantics against independently generated Python evidence.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { indexData, overview } from "./web/model.js";
import { ANALYSIS_VERSION, aggregateTransitions, buildAnalysis, tracePaths } from "./web/analysis.js";

async function json(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
}

const [data, reference] = await Promise.all([
  json("./web/data/demo.json"),
  json("./docs/story-evidence.json"),
]);
assert.equal(data.version, reference.dataVersion);
assert.equal(ANALYSIS_VERSION, "question-paths-v1");
const index = indexData(data);
const state = {
  classes: reference.classes,
  problem: reference.anchor,
  traceSkill: reference.skill,
  group: "all",
  target: "all",
  outcome: "all",
  pattern: "all",
  horizon: 3,
};
const all = buildAnalysis(index, state);
const observed = reference.allAnchors.observedByStep;
assert.equal(all.basePaths.length, reference.allAnchors.students);
assert.deepEqual(all.coverage.observedByStep, observed);
assert.deepEqual(
  all.coverage.unobservedByStep,
  observed.map((n) => 90 - n),
);
assert.equal(all.graph.nodes.filter((node) => node.step === 1).length, reference.distinctNextProblems);
assert.deepEqual(
  Object.fromEntries(all.outcomes.patterns.map((row) => [row.pattern, row.n])),
  reference.allAnchors.followPatterns,
);
assert.equal(all.outcomes.completeN, reference.allAnchors.completeThreeFollowups);
assert.equal(all.outcomes.incompleteN, 15);
assert.equal(
  all.graph.nodes.some((node) => node.problemId == null),
  false,
);
assert.deepEqual(
  all.basePaths,
  tracePaths(index, { ...state, group: "incorrectThenHint", target: "61103" }),
);

const cells = overview(index, state.classes, state.traceSkill).problems.get(state.problem).cells;
assert.deepEqual(
  [...cells.values()]
    .sort((a, b) => a.classId - b.classId)
    .map((cell) => [cell.affected.size, cell.students.size]),
  [
    [7, 11],
    [22, 39],
    [12, 17],
    [7, 10],
    [8, 13],
  ],
);
for (const cell of cells.values()) {
  assert.equal(cell.firstIncorrect.size + cell.hintFirst.size + cell.stepsFirst.size, cell.affected.size);
}

const hintState = { ...state, group: "incorrectThenHint" };
const hint = buildAnalysis(index, hintState);
assert.equal(hint.paths.length, reference.incorrectThenHint.students);
assert.deepEqual(hint.coverage.observedByStep, reference.incorrectThenHint.observedByStep);
assert.equal(hint.paths.filter((path) => path.events[1]?.correct).length, 13);
const allTarget = buildAnalysis(index, { ...state, target: "61103" });
const selectedTarget = buildAnalysis(index, { ...hintState, target: "61103" });
assert.deepEqual(
  [allTarget.paths.length, allTarget.paths.filter((path) => path.events[1].correct).length],
  [6, 3],
);
assert.deepEqual(
  [selectedTarget.paths.length, selectedTarget.paths.filter((path) => path.events[1].correct).length],
  [3, 2],
);
assert.deepEqual(
  selectedTarget.paths.map((path) => path.student).sort((a, b) => a - b),
  [79481, 80228, 81896],
);
assert.deepEqual(
  selectedTarget.stages.map((stage) => stage.n),
  [90, 23, 3],
);
for (const stage of selectedTarget.stages) {
  const restored = buildAnalysis(index, { ...hintState, target: "61103", ...stage.reset });
  assert.equal(restored.paths.length, stage.n);
}

const successState = { ...hintState, outcome: "success" };
const success = buildAnalysis(index, successState);
assert.equal(success.paths.length, reference.incorrectThenHintAndNextFirstCorrect.students);
assert.equal(success.outcomes.sustainedN, 4);
assert.equal(success.outcomes.recurringN, 9);
assert.equal(success.outcomes.incompleteN, 0);
assert.deepEqual(Object.fromEntries(success.outcomes.patterns.map((row) => [row.pattern, row.n])), {
  111: 4,
  101: 5,
  100: 3,
  110: 1,
});
for (const [pattern, n] of [
  ["sustained", 4],
  ["recurring", 9],
  ["incomplete", 0],
  ["101", 5],
]) {
  const result = buildAnalysis(index, { ...successState, pattern });
  assert.equal(result.paths.length, n);
  assert.deepEqual(
    result.outcomes,
    success.outcomes,
    "Pattern choices must retain the same pre-pattern denominator.",
  );
}
const missing = buildAnalysis(index, { ...state, target: "none" });
assert.equal(missing.paths.length, 5);
assert.ok(
  missing.paths.every((path) => path.pattern === "???" && path.missingReason === "no-eligible-followup"),
);
assert.equal(buildAnalysis(index, { ...state, outcome: "missing" }).paths.length, 5);
const oneStep = buildAnalysis(index, { ...successState, horizon: 1 });
assert.deepEqual(oneStep.paths, success.paths);
assert.deepEqual(oneStep.coverage, success.coverage);
assert.ok(oneStep.graph.nodes.every((node) => node.step <= 1));
assert.deepEqual(oneStep.graph, aggregateTransitions(success.paths, 1));

// Every graph member must refer to a real, adjacent pair in the selected student's path.
for (const result of [all, hint, selectedTarget, success, oneStep, missing]) {
  const byStudent = new Map(result.paths.map((path) => [path.student, path]));
  const nodeIds = new Set(result.graph.nodes.map((node) => node.id));
  for (const node of result.graph.nodes) {
    assert.equal(node.n, new Set(node.studentIds).size);
    assert.equal(node.n, node.orderIds.length);
    for (let i = 0; i < node.n; i++) {
      const event = byStudent.get(node.studentIds[i]).events[node.step];
      assert.equal(event.problem, node.problemId);
      assert.equal(event.order, node.orderIds[i]);
    }
  }
  for (const link of result.graph.links) {
    assert.ok(nodeIds.has(link.source) && nodeIds.has(link.target));
    assert.equal(link.n, link.members.length);
    assert.equal(link.n, new Set(link.members.map((member) => member.studentId)).size);
    const sourceStep = Number(link.source.split("/")[0]);
    for (const member of link.members) {
      const events = byStudent.get(member.studentId).events;
      assert.equal(events[sourceStep].order, member.sourceOrderId);
      assert.equal(events[sourceStep + 1].order, member.targetOrderId);
      assert.equal(link.target, sourceStep + 1 + "/" + events[sourceStep + 1].problem);
    }
  }
}
for (const sample of reference.individualEvidence) {
  const actual = all.paths.find((path) => path.student === sample[0].student).events;
  assert.deepEqual(
    actual.map((event) => [event.order, event.problem, event.correct, event.hints, event.attempts]),
    sample.map((event) => [event.order, event.problem, event.correct, event.hints, event.attempts]),
  );
}

// Small boundary fixture: allow a return to an older question; skip only consecutive repeats.
// A student in another class must not contribute a later event to this anchor's path.
const fixture = indexData({
  schema: 1,
  version: "test",
  skillNames: {},
  rows: [
    [1, 10, 1, 11, 0, 0, 1, 2, [47]],
    [2, 10, 2, 11, 0, 0, 1, 2, [47]],
    [3, 20, 3, 11, 0, 0, 1, 2, [47]],
    [4, 10, 3, 11, 1, 0, 0, 1, [47]],
    [5, 10, 1, 11, 1, 0, 0, 1, [47]],
    [6, 10, 1, 12, 1, 0, 0, 1, [47]],
    [7, 10, 1, 12, 0, 0, 0, 2, [47]],
    [8, 10, 1, 11, 1, 0, 0, 1, [47]],
    [9, 10, 1, 13, 1, 0, 0, 1, [47]],
    [10, 20, 2, 12, 1, 0, 0, 1, [47]],
    [11, 10, 2, 12, 1, 0, 0, 1, [48]],
    [12, 20, 3, 12, 1, 0, 0, 1, [47]],
    [13, 20, 3, 13, 0, 0, 1, 2, [47]],
  ],
});
const fixtureState = { ...state, classes: [10, 20], problem: 11 };
const fixtureResult = buildAnalysis(fixture, fixtureState);
assert.deepEqual(
  fixtureResult.paths.find((path) => path.student === 1).events.map((event) => event.order),
  [1, 6, 8, 9],
);
assert.equal(fixtureResult.paths.find((path) => path.student === 2).pattern, "???");
assert.equal(fixtureResult.paths.find((path) => path.student === 3).anchorClassId, 20);
assert.equal(buildAnalysis(fixture, { ...fixtureState, group: "firstCorrect" }).paths.length, 0);
assert.equal(buildAnalysis(fixture, { ...fixtureState, pattern: "recurring" }).paths[0].pattern, "10?");
assert.ok(
  buildAnalysis(fixture, { ...fixtureState, pattern: "incomplete" }).paths.some(
    (path) => path.pattern === "10?",
  ),
);
const noSkill = buildAnalysis(fixture, { ...fixtureState, traceSkill: 0 });
assert.ok(
  noSkill.paths.every((path) => path.events.length === 1 && path.missingReason === "missing-skill"),
);

console.log(
  "PASS · question paths, 90→23→3 cohorts, 13→4/9 patterns, real graph edges, missing records and three-step boundaries.",
);
