// Run with `node verify-domains.mjs`; the optional full export is checked when present.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { indexData } from "./web/model.js";
import {
  DOMAIN_DEFINITIONS,
  DOMAIN_METRICS,
  SKILL_DEFINITIONS,
  aggregateDomains,
  getDomainDetail,
  skillInfo,
} from "./web/domain-model.js";

async function json(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
}
const [catalog, data] = await Promise.all([json("./skill-catalog.json"), json("./web/data/demo.json")]);
const index = indexData(data);
const overview = aggregateDomains(index, index.classes);
const defined = new Map(SKILL_DEFINITIONS.map((skill) => [skill.id, skill]));
assert.equal(defined.size, 123);
assert.equal(SKILL_DEFINITIONS.length, 123);
for (const entry of catalog.filter((entry) => entry.skillId != null)) {
  const skill = defined.get(Number(entry.skillId));
  assert.ok(skill, "Catalog ID missing from the explicit taxonomy: " + entry.skillId);
  assert.equal(
    skill.name,
    entry.name?.trim() || null,
    "English name must remain auditable against the catalog.",
  );
  if (!entry.name) assert.equal(skill.domainId, "unclassified");
}
assert.equal(
  DOMAIN_DEFINITIONS.every((domain) => domain.custom === true),
  true,
);
assert.equal(DOMAIN_DEFINITIONS.find((domain) => domain.id === "unclassified").skillIds.length, 12);
assert.equal(skillInfo(index, 999999).domainId, "unclassified");
assert.equal(skillInfo(index, null).domainId, "missing");

// Counts independently reproduced from demo.json using Python stdlib and an explicit ID map.
const expectedDomains = {
  number: [6089, 1518],
  fraction: [16966, 7329],
  algebra: [482, 126],
  geometry: [1214, 442],
  measurement: [623, 259],
  statistics: [4509, 2207],
  unclassified: [3336, 2177],
  missing: [0, 0],
};
assert.deepEqual(
  [overview.totals.n, overview.totals.sourceRecordN, overview.totals.studentN, overview.totals.problemN],
  [28190, 28615, 363, 6860],
);
assert.deepEqual(overview.totals.counts, {
  affected: 11032,
  firstIncorrect: 7345,
  hintFirst: 2811,
  stepsFirst: 876,
});
assert.equal(overview.totals.crossDomainRecordN, 3046);
assert.equal(overview.totals.domainMembershipN, 33219);
for (const domain of overview.domains) {
  assert.deepEqual([domain.n, domain.counts.affected], expectedDomains[domain.id]);
  assert.equal(
    domain.n,
    [...domain.cells.values()].reduce((sum, cell) => sum + cell.n, 0),
  );
  assert.equal(domain.cells.size, index.classes.length);
  const detail = getDomainDetail(index, index.classes, domain.id);
  assert.equal(
    detail.questions.reduce((sum, question) => sum + question.n, 0),
    domain.n,
  );
  for (const metric of DOMAIN_METRICS) {
    assert.equal(
      detail.questions.reduce((sum, question) => sum + question.counts[metric], 0),
      domain.counts[metric],
    );
  }
}
assert.equal(
  overview,
  aggregateDomains(index, [...index.classes].reverse()),
  "Class order must reuse the same aggregate cache.",
);
assert.equal(overview, aggregateDomains(index, [...index.classes, index.classes[0]]));
const fraction = getDomainDetail(index, index.classes, "fraction");
const question = fraction.questions.find((entry) => entry.id === 61117);
assert.deepEqual([question.n, question.k, question.studentN, question.classN], [90, 56, 90, 5]);
assert.deepEqual(
  [...question.cells].sort(([a], [b]) => a - b).map(([, cell]) => [cell.counts.affected, cell.n]),
  [
    [7, 11],
    [22, 39],
    [12, 17],
    [7, 10],
    [8, 13],
  ],
);
assert.deepEqual(question.skillIds, [47]);
assert.equal(fraction.skills.find((entry) => entry.id === 47).label, "分数、小数与百分数互换");
const hintQuestion = getDomainDetail(index, index.classes, "fraction", {
  metric: "hintFirst",
  sort: "count",
}).questions.find((entry) => entry.id === 61117);
assert.deepEqual([hintQuestion.n, hintQuestion.k, hintQuestion.rate], [90, 22, 22 / 90]);
assert.deepEqual(
  aggregateDomains(index, []).domains.map((domain) => domain.n),
  Array(8).fill(0),
);
assert.equal(getDomainDetail(index, [], "fraction").questions.length, 0);

// Unsorted input verifies earliest encounter selection. Same-domain tags deduplicate;
// different domains overlap; missing/new skills remain visible; cross-class students stay distinct records.
const fixture = indexData({
  schema: 1,
  version: "fixture",
  skillNames: {},
  rows: [
    [20, 10, 1, 100, 1, 0, 0, 1, [47]],
    [1, 10, 1, 100, 0, 0, 1, 2, [47, 48, 49]],
    [2, 10, 1, 101, 1, 0, 0, 1, []],
    [3, 20, 1, 100, 0, 1, 1, 1, [47]],
    [4, 10, 2, 100, 0, 2, 0, 1, [999, 37, 47]],
    [5, 10, 2, 102, 1, 0, 0, 1, [999]],
  ],
});
const fixtureResult = aggregateDomains(fixture, [10, 20]);
assert.equal(fixtureResult.totals.n, 5);
assert.equal(fixtureResult.totals.studentN, 2);
assert.equal(fixtureResult.totals.crossDomainRecordN, 2);
assert.equal(fixtureResult.totals.domainMembershipN, 7);
assert.equal(fixtureResult.totals.missingSkillN, 1);
assert.equal(fixtureResult.totals.unclassifiedSkillN, 2);
assert.equal(fixtureResult.domainById.get("fraction").n, 3);
assert.equal(fixtureResult.domainById.get("number").n, 1);
assert.equal(fixtureResult.domainById.get("unclassified").n, 2);
assert.equal(fixtureResult.domainById.get("missing").n, 1);
assert.deepEqual(fixtureResult.totals.counts, {
  affected: 3,
  firstIncorrect: 1,
  hintFirst: 1,
  stepsFirst: 1,
});
const fixtureFraction = getDomainDetail(fixture, [10, 20], "fraction");
assert.equal(fixtureFraction.skills.find((skill) => skill.id === 47).n, 3);
assert.equal(fixtureFraction.skills.find((skill) => skill.id === 48).n, 1);
assert.equal(fixtureFraction.questions[0].n, 3);
assert.deepEqual(fixtureFraction.questions[0].domainSkillIds, [47, 48]);
assert.deepEqual(fixtureFraction.questions[0].skillIds, [37, 47, 48, 49, 999]);
const unknown = getDomainDetail(fixture, [10, 20], "unclassified");
assert.deepEqual(
  unknown.skills.map((skill) => skill.id).sort((a, b) => a - b),
  [37, 999],
);
assert.equal(unknown.domain.n, 2, "Two unknown skills on one encounter count once for the domain.");
assert.equal(getDomainDetail(fixture, [10, 20], "missing").skills[0].id, null);

let fullChecked = false;
try {
  const full = indexData(await json("./web/data/full.json"));
  const fullOverview = aggregateDomains(full, full.classes);
  assert.deepEqual(
    [fullOverview.totals.n, fullOverview.totals.studentN, fullOverview.totals.classN],
    [271928, 4214, 250],
  );
  assert.equal(fullOverview.domainById.get("missing").n, 15749);
  assert.equal(fullOverview.domainById.get("unclassified").skillN, 12);
  const selected = aggregateDomains(full, index.classes);
  assert.deepEqual(selected.totals, overview.totals);
  for (const domain of selected.domains)
    assert.deepEqual([domain.n, domain.counts.affected], expectedDomains[domain.id]);
  fullChecked = true;
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
console.log(
  "PASS · 123 auditable skill IDs, first-encounter domain/skill/question counts, multi-skill overlap, missing labels, metric denominators and cache" +
    (fullChecked ? "; full export matched." : "; optional full export absent."),
);
