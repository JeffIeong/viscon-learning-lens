// Compare the browser's analysis model with the independently exported Python evidence.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { indexData, overview, rankProblems, trace } from "./web/model.js";
import { pathsFromAnchor } from "./web/paper-drawings.js";

async function json(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
}

const [data, reference] = await Promise.all([json("./web/data/demo.json"), json("./story-61117.json")]);
const index = indexData(data);
const classes = reference.classFilter.map(Number);
const summary = overview(index, classes, 0);
const ranked = rankProblems(summary, classes.length, 10, 0.4);
const anchor = ranked.find((row) => row.p.id === Number(reference.problemId));
assert.equal(anchor.classes.length, 5);
assert.equal(anchor.affected, 56);
assert.equal(summary.count, 28615);
const evidence = trace(index, Number(reference.problemId), Number(reference.skillId), classes);
const actual = evidence.map(({ a, next, group }) => ({
  classId: String(a.classId),
  studentId: String(a.student),
  group,
  anchorOrderId: String(a.order),
  nextOrderId: next ? String(next.order) : null,
  nextProblemId: next ? String(next.problem) : null,
  nextCorrect: next?.correct ?? null,
}));
assert.deepEqual(actual, reference.evidence);
const paths = pathsFromAnchor(index, evidence, Number(reference.skillId));
assert.deepEqual([0,1,2,3].map(i => paths.filter(p => p.events[i]).length), [90,85,81,75]);
assert.deepEqual(paths.find(p=>p.student===81896).events.map(e=>e.problem), [61117,61103,61097,61115]);
for (const g of reference.groups) {
  const rows = evidence.filter((e) => e.group === g.group);
  const observed = rows.filter((e) => e.next);
  assert.deepEqual(
    [rows.length, observed.length, observed.filter((e) => e.next.correct).length],
    [g.students, g.observed, g.firstCorrect],
  );
}
for (const target of reference.targets) {
  const rows = evidence.filter(
    (e) => e.group === target.group && e.next?.problem === Number(target.problemId),
  );
  assert.deepEqual(
    [rows.length, rows.filter((e) => e.next.correct).length],
    [target.observed, target.firstCorrect],
  );
}
console.log("PASS · 5 classes, 90 paired or unobserved students, all group and destination counts.");
