import { groups } from "./model.js";
import { ANALYSIS_VERSION } from "./analysis.js";

const FORMAT = "learning-lens-stories";
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_STORIES = 100;
const MAX_IDS = 100000;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const fail = (label) => {
  throw Error("故事数据不合法：" + label);
};

function number(value, fallback, label, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const result = value === undefined ? fallback : value;
  if (!Number.isSafeInteger(result) || result < min || result > max) fail(label);
  return result;
}

function text(value, fallback, label, max = 4000) {
  const result = value === undefined ? fallback : value;
  if (typeof result !== "string" || result.length > max) fail(label);
  return result;
}

function choice(value, fallback, values, label) {
  const result = value === undefined ? fallback : value;
  if (!values.includes(result)) fail(label);
  return result;
}

function ids(value, label, max = MAX_IDS) {
  if (!Array.isArray(value) || value.length > max) fail(label);
  return [...new Set(value.map((id) => number(id, undefined, label, 1)))];
}

function version(value) {
  if (typeof value !== "string" || !/^[\w.-]{1,128}$/.test(value)) fail("数据版本");
  return value;
}

function selection(input, { legacy = false } = {}) {
  if (!object(input)) fail("缺少筛选条件");
  const target = input.target === undefined ? "all" : String(input.target);
  if (!["all", "none"].includes(target) && !/^[1-9]\d*$/.test(target)) fail("后续题号");
  if (!["all", "none"].includes(target)) number(Number(target), undefined, "后续题号", 1);
  const pattern = legacy ? "all" : text(input.pattern, "all", "三题模式", 20);
  if (!["all", "sustained", "recurring", "incomplete"].includes(pattern) && !/^[01?]{3}$/.test(pattern))
    fail("三题模式");
  const horizon = legacy ? 1 : choice(input.horizon, 1, [1, 3], "观察窗口");
  if (input.expanded !== undefined && typeof input.expanded !== "boolean") fail("展开状态");
  return {
    classes: ids(input.classes ?? [], "班级", 1000),
    skill: number(input.skill, 0, "概览知识点"),
    minN: number(input.minN, 10, "最低人数", 1, 10000),
    minRate: number(input.minRate, 40, "困难比例", 0, 100),
    matrixMetric: choice(
      input.matrixMetric,
      "affected",
      ["affected", "firstIncorrect", "hintFirst", "stepsFirst"],
      "矩阵指标",
    ),
    query: text(input.query, "", "搜索内容", 200),
    problem: number(input.problem, 61117, "起点题"),
    traceSkill: number(input.traceSkill, 47, "追踪知识点"),
    group: choice(input.group, "all", ["all", ...Object.keys(groups)], "起点行为"),
    outcome: choice(input.outcome, "all", ["all", "success", "difficulty", "missing"], "下一题结果"),
    peerScope: choice(input.peerScope, "class", ["class", "selected"], "同伴范围"),
    openTeeth: number(input.openTeeth, 7, "历史展开", 0, 7),
    peerOrder: number(input.peerOrder, 0, "所选历史记录"),
    target,
    student: number(input.student, 0, "学生"),
    horizon,
    pattern,
    compareStudent: number(input.compareStudent, 0, "对照学生"),
    expanded: input.expanded ?? false,
  };
}

/** Return URLSearchParams. New links include all selection fields and both versions. */
export function encodeSelection(state, scope, dataVersion) {
  const normalized = selection(state);
  const params = new URLSearchParams({
    scope: choice(scope, "demo", ["demo", "full"], "数据范围"),
    dataVersion: version(dataVersion),
    analysisVersion: ANALYSIS_VERSION,
  });
  for (const [key, value] of Object.entries(normalized))
    params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  return params;
}

/** Decode a query, preserving old figures links while exposing their missing version. */
export function decodeSelection(search, index) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  const scope = choice(params.get("scope") ?? undefined, "demo", ["demo", "full"], "数据范围");
  const dataVersion = params.get("dataVersion") ?? params.get("version");
  if (dataVersion !== null && version(dataVersion) !== index.version)
    throw Error("链接的数据版本与当前文件不同，请恢复原数据后查看。");
  const analysisVersion = params.get("analysisVersion");
  if (analysisVersion && analysisVersion !== ANALYSIS_VERSION)
    throw Error("链接的分析口径版本不兼容，无法恢复原来的筛选。");
  const legacy = !analysisVersion;
  const input = {};
  const numeric = new Set([
    "skill",
    "minN",
    "minRate",
    "problem",
    "traceSkill",
    "openTeeth",
    "peerOrder",
    "student",
    "horizon",
    "compareStudent",
  ]);
  const known = Object.keys(selection({}));
  for (const key of known) {
    if (!params.has(key)) continue;
    const value = params.get(key);
    if (key === "classes") input[key] = value === "" ? [] : value.split(",").map((v) => Number(v));
    else if (key === "expanded") {
      if (!["true", "false"].includes(value)) fail("展开状态");
      input[key] = value === "true";
    } else if (numeric.has(key)) {
      if (value === "") fail(key);
      input[key] = Number(value);
    } else input[key] = value;
  }
  if (!own(input, "classes")) input.classes = [...index.classes];
  if (!params.has("traceSkill") && params.has("skill")) {
    input.traceSkill = input.skill;
    input.skill = 0;
  }
  // Old figures displayed a three-step context but did not support pattern filtering.
  if (legacy) {
    input.horizon = 3;
    input.pattern = "all";
  }
  const state = selection(input);
  if (state.classes.some((id) => !index.classes.includes(id)))
    throw Error("链接包含当前数据中不存在的班级，未自动改变群体范围。");
  if (state.traceSkill && !index.skills.includes(state.traceSkill))
    throw Error("链接的追踪知识点不在当前数据中。");
  const warnings = [];
  if (!dataVersion)
    warnings.push("旧链接未记录数据版本，正在使用当前" + (scope === "demo" ? "案例" : "全量") + "数据。");
  if (legacy) warnings.push("旧链接使用原有三步展示情境，没有三题模式筛选。");
  return { scope, dataVersion, state, legacy, warnings };
}

function evidenceIds(value) {
  if (value === undefined) return { studentIds: [], orderIds: [] };
  if (object(value) && (own(value, "studentIds") || own(value, "orderIds")))
    return {
      studentIds: ids(value.studentIds ?? [], "证据学生"),
      orderIds: ids(value.orderIds ?? [], "证据记录"),
    };
  const paths = Array.isArray(value) ? value : object(value) ? value.paths : undefined;
  if (!Array.isArray(paths) || paths.length > MAX_IDS) fail("证据列表");
  const students = [],
    orders = [];
  for (const path of paths) {
    if (!object(path)) fail("证据记录");
    const events = path.events ?? [path.a, path.next].filter(Boolean);
    const student = path.student ?? path.a?.student;
    if (student !== undefined) students.push(student);
    if (!Array.isArray(events)) fail("证据练习序列");
    for (const e of events) {
      if (!object(e)) fail("证据练习");
      orders.push(e.order);
    }
  }
  return { studentIds: ids(students, "证据学生"), orderIds: ids(orders, "证据记录") };
}

function story(item) {
  if (!object(item)) fail("故事节点");
  const legacy = item.analysisVersion === undefined || item.analysisVersion === null;
  if (!legacy && item.analysisVersion !== ANALYSIS_VERSION) fail("分析口径版本不兼容");
  const note = text(item.note, undefined, "观察文字");
  if (!note.trim()) fail("观察文字为空");
  return {
    scope: choice(item.scope, "demo", ["demo", "full"], "数据范围"),
    version: version(item.version),
    analysisVersion: legacy ? null : ANALYSIS_VERSION,
    legacy,
    state: selection(item.state, { legacy }),
    note,
    evidence: evidenceIds(item.evidence),
  };
}

export function buildStorySnapshot({ scope, version, state, note, evidence }) {
  return story({ scope, version, analysisVersion: ANALYSIS_VERSION, state, note, evidence });
}

/** Export an envelope; parseStories also accepts earlier bare arrays from localStorage. */
export function serializeStories(book) {
  if (!Array.isArray(book) || book.length > MAX_STORIES) fail("最多保存 100 个节点");
  const result = JSON.stringify({ format: FORMAT, schema: 2, stories: book.map(story) }, null, 2);
  if (new TextEncoder().encode(result).length > MAX_BYTES) fail("导出内容超过 2 MiB");
  return result;
}

export function parseStories(input) {
  if (typeof input !== "string" || new TextEncoder().encode(input).length > MAX_BYTES)
    fail("导入内容超过 2 MiB");
  let parsed;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw Error("故事文件不是有效的 JSON。");
  }
  const book = Array.isArray(parsed)
    ? parsed
    : object(parsed) && parsed.format === FORMAT && parsed.schema === 2
      ? parsed.stories
      : null;
  if (!Array.isArray(book) || book.length > MAX_STORIES) fail("故事格式或节点数量（最多 100 个）");
  return book.map(story);
}
