import assert from "node:assert/strict";
import fs from "node:fs";
import { indexData } from "./web/model.js";
import { ANALYSIS_VERSION, buildAnalysis } from "./web/analysis.js";
import {
  encodeSelection,
  decodeSelection,
  buildStorySnapshot,
  serializeStories,
  parseStories,
} from "./web/story-state.js";

const data = JSON.parse(fs.readFileSync(new URL("./web/data/demo.json", import.meta.url), "utf8"));
const index = indexData(data);
const base = {
  classes: [12340, 12438, 12542, 13241, 13804],
  problem: 61117,
  traceSkill: 47,
  group: "incorrectThenHint",
  outcome: "all",
  target: "61103",
  student: 81896,
  horizon: 3,
  pattern: "all",
  compareStudent: 79481,
  expanded: true,
  peerScope: "selected",
  matrixMetric: "hintFirst",
};

// A URL from the explorer must preserve the exact final cohort on the figures page.
for (const [state, expected] of [
  [base, 3],
  [{ ...base, target: "all", outcome: "success", pattern: "recurring" }, 9],
  [{ ...base, target: "all", outcome: "success", pattern: "sustained" }, 4],
  [{ ...base, target: "all", horizon: 1 }, 23],
  [{ ...base, classes: [12340], target: "all", group: "otherFirstIncorrect" }, 0],
  [{ ...base, target: "999999999" }, 0],
  [
    {
      ...base,
      target: "all",
      horizon: 1,
      outcome: "success",
      pattern: "recurring",
      matrixMetric: "firstIncorrect",
    },
    9,
  ],
]) {
  const encoded = encodeSelection(state, "demo", index.version);
  assert.ok(encoded instanceof URLSearchParams);
  const decoded = decodeSelection(encoded.toString(), index);
  const before = buildAnalysis(index, state);
  const after = buildAnalysis(index, decoded.state);
  assert.equal(after.paths.length, expected);
  assert.deepEqual(after.paths, before.paths);
  assert.deepEqual(decoded.warnings, []);
  assert.equal(decoded.state.compareStudent, state.compareStudent);
  assert.equal(decoded.state.peerScope, "selected");
  assert.equal(decoded.state.horizon, state.horizon);
  assert.equal(decoded.state.matrixMetric, state.matrixMetric);
  assert.equal(decoded.state.pattern, state.pattern);
  if (state.horizon === 1) {
    assert.ok(after.graph.nodes.every((node) => node.step <= 1));
    if (state.pattern === "recurring") assert.ok(after.paths.every((path) => path.events.length === 4));
  }
  const snapshot = buildStorySnapshot({
    scope: "demo",
    version: index.version,
    state,
    note: "复查同一题对的分化",
    evidence: before.paths,
  });
  assert.equal(snapshot.analysisVersion, ANALYSIS_VERSION);
  assert.deepEqual(
    snapshot.evidence.studentIds,
    before.paths.map((p) => p.student),
  );
  assert.deepEqual(snapshot.evidence.orderIds, [
    ...new Set(before.paths.flatMap((p) => p.events.map((e) => e.order))),
  ]);
  const roundtrip = parseStories(serializeStories([snapshot]));
  assert.deepEqual(roundtrip, [snapshot]);
  assert.equal(roundtrip[0].state.matrixMetric, state.matrixMetric);
  assert.deepEqual(buildAnalysis(index, roundtrip[0].state).paths, before.paths);
}

// The old link intentionally represented every anchor, while old stories used next-question semantics.
const oldLink = decodeSelection("?scope=demo&skill=47&problem=61117&student=81896", index);
assert.equal(oldLink.legacy, true);
assert.equal(oldLink.dataVersion, null);
assert.equal(oldLink.state.traceSkill, 47);
assert.equal(oldLink.state.group, "all");
assert.equal(buildAnalysis(index, oldLink.state).paths.length, 90);
assert.ok(oldLink.warnings.length);
assert.equal(oldLink.state.matrixMetric, "affected");
for (const matrixMetric of ["affected", "firstIncorrect", "hintFirst", "stepsFirst"]) {
  const state = { ...base, matrixMetric };
  assert.equal(
    decodeSelection(encodeSelection(state, "demo", index.version), index).state.matrixMetric,
    matrixMetric,
  );
  const saved = buildStorySnapshot({ scope: "demo", version: index.version, state, note: "矩阵指标回放" });
  assert.equal(parseStories(serializeStories([saved]))[0].state.matrixMetric, matrixMetric);
}
const legacy = parseStories(
  JSON.stringify([
    {
      scope: "demo",
      version: index.version,
      state: base,
      note: "旧版下一题故事",
    },
  ]),
)[0];
assert.equal(legacy.legacy, true);
assert.equal(legacy.analysisVersion, null);
assert.equal(legacy.state.horizon, 1);
assert.equal(legacy.state.pattern, "all");
assert.equal(parseStories(serializeStories([legacy]))[0].analysisVersion, null);

assert.throws(() => decodeSelection(encodeSelection(base, "demo", "other-version"), index), /数据版本/);
assert.throws(() => decodeSelection("?analysisVersion=future", index), /分析口径/);
assert.throws(() => decodeSelection("?classes=9999999", index), /班级/);
assert.throws(() => decodeSelection("?group=bogus", index), /起点行为/);
assert.throws(() => decodeSelection("?target=not-a-question", index), /后续题号/);
assert.throws(() => decodeSelection("?matrixMetric=bogus", index), /矩阵指标/);
assert.throws(() => parseStories("not-json"), /JSON/);
assert.throws(() => parseStories("[]".padEnd(2 * 1024 * 1024 + 1)), /2 MiB/);
assert.throws(() => serializeStories(Array(101).fill(legacy)), /100/);
assert.throws(() => parseStories(JSON.stringify([{ ...legacy, analysisVersion: "future" }])), /版本/);
assert.throws(
  () =>
    buildStorySnapshot({
      scope: "demo",
      version: index.version,
      state: { ...base, horizon: 2 },
      note: "bad",
    }),
  /观察窗口/,
);
assert.throws(
  () => buildStorySnapshot({ scope: "demo", version: index.version, state: base, note: "a".repeat(4001) }),
  /观察文字/,
);
console.log(
  "PASS · URL/story roundtrips preserve cohorts, evidence, all four matrix metrics, one-step display with three-step filters, and legacy semantics.",
);
