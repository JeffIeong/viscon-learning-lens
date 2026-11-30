import { groups, indexData, overview, rankProblems, trace } from "./model.js";
import { drawFlow, drawPeerPath, outcomeOf } from "./path-views.js";
import { buildAnalysis, ANALYSIS_VERSION } from "./analysis.js";
import { drawQuestionFlow, drawSequenceRows } from "./question-views.js";
import {
  encodeSelection,
  decodeSelection,
  buildStorySnapshot,
  serializeStories,
  parseStories,
} from "./story-state.js";

const $ = (id) => document.getElementById(id);
const area = (id) => d3.select("#" + id);
const clear = (id) => {
  const node = area(id);
  node.selectAll("*").remove();
  return node;
};
const fmt = (n) => n.toLocaleString("zh-CN");
const pct = (n) => Math.round(100 * n) + "%";
const empty = (node, message) => node.append("p").attr("class", "empty").text(message);
const pageSize = 4;
const exampleClasses = [12340, 12438, 12542, 13241, 13804];
const defaultGroup = "incorrectThenHint";
const bookKey = "learning-lens.story.v1";
let index, scope, state, summary, ranked, filtered, evidence, currentSkills, analysis;
let overviewKey,
  rankingKey,
  traceKey,
  page = 0,
  loadTicket = 0;
let book = [],
  playback = null;
try {
  book = parseStories(localStorage.getItem(bookKey) || "[]");
} catch {
  /* The explorer also works when browser storage is unavailable. */
}

function defaults(classes) {
  return {
    classes: [...classes],
    skill: 0,
    minN: 10,
    minRate: 40,
    query: "",
    problem: 61117,
    traceSkill: 47,
    group: "all",
    outcome: "all",
    peerScope: "class",
    openTeeth: 7,
    peerOrder: 0,
    target: "all",
    student: 0,
    compareStudent: 0,
    horizon: 1,
    pattern: "all",
    expanded: false,
    matrixMetric: "affected",
  };
}

function options(element, items, value) {
  d3.select(element)
    .selectAll("option")
    .data(items)
    .join("option")
    .attr("value", (d) => d[0])
    .text((d) => d[1]);
  element.value = String(value);
}

const translations = { 47: "分数、小数与百分数互换", 311: "解至多两步的方程", 312: "解两步以上的方程" };
function skillName(id) {
  return translations[id] || index.names[id] || "知识点 " + id;
}

async function loadDataset(nextScope) {
  const ticket = ++loadTicket;
  $("status").textContent = "正在载入" + (nextScope === "demo" ? "五班案例…" : "全量练习数据…");
  try {
    const response = await fetch("data/" + nextScope + ".json");
    if (!response.ok)
      throw Error(
        nextScope === "full"
          ? "全量数据尚未生成。在仓库根目录运行 python build_data.py，再选择全量数据。"
          : "无法读取案例数据，请通过 README 中的本地启动地址打开。",
      );
    const data = await response.json();
    if (ticket !== loadTicket) return false;
    if (data.scope !== nextScope) throw Error("数据范围与文件名不一致。");
    index = indexData(data);
    scope = nextScope;
    state = defaults(index.classes);
    let urlWarning = "";
    if (ticket === 1 && location.search) {
      const restored = decodeSelection(location.search, index);
      if (!restored.dataVersion || restored.dataVersion === index.version) {
        state = { ...state, ...restored.state };
      } else urlWarning = "链接的数据版本与当前文件不同，已显示当前数据的默认范围。";
    }
    overviewKey = rankingKey = traceKey = null;
    page = 0;
    $("dataset").value = scope;
    options($("skill"), [[0, "全部知识点"], ...index.skills.map((s) => [s, skillName(s)])], 0);
    $("status").textContent = "";
    render();
    if (urlWarning) $("status").textContent = urlWarning;
    return true;
  } catch (err) {
    if (ticket === loadTicket) {
      $("status").textContent = err.message;
      $("dataset").value = scope || "demo";
    }
    return false;
  }
}

function edit(change) {
  if (!state) return;
  playback = null;
  $("status").textContent = "";
  if (["classes", "problem", "skill", "traceSkill", "group"].some((k) => k in change)) {
    change = { target: "all", outcome: "all", pattern: "all", student: 0, compareStudent: 0, ...change };
  } else if ("target" in change || "outcome" in change) {
    change = { pattern: "all", student: 0, compareStudent: 0, ...change };
  }
  Object.assign(state, change);
  render();
}

function render() {
  const oKey = JSON.stringify([state.classes, state.skill]);
  if (oKey !== overviewKey) {
    summary = overview(index, state.classes, state.skill);
    overviewKey = oKey;
    rankingKey = null;
  }
  const rKey = [oKey, state.minN, state.minRate].join("|");
  if (rankingKey !== rKey) {
    ranked = rankProblems(summary, state.classes.length, state.minN, state.minRate / 100);
    rankingKey = rKey;
  }
  filtered = ranked.filter((r) => String(r.p.id).includes(state.query.trim()));
  if (!filtered.some((r) => r.p.id === state.problem)) {
    state.problem = filtered[0]?.p.id ?? 0;
    state.student = 0;
    state.target = "all";
    state.outcome = state.pattern = "all";
    state.compareStudent = 0;
  }
  const p = summary.problems.get(state.problem);
  currentSkills = p ? [...p.tags].sort((a, b) => a - b) : [];
  if (state.skill) state.traceSkill = state.skill;
  else if (!currentSkills.includes(state.traceSkill)) state.traceSkill = currentSkills[0] || 0;
  const tKey = JSON.stringify([state.classes, state.problem, state.traceSkill]);
  if (traceKey !== tKey) {
    evidence = p ? trace(index, p.id, state.traceSkill, state.classes) : [];
    traceKey = tKey;
  }
  $("skill").value = state.skill;
  $("minN").value = state.minN;
  $("minRate").value = state.minRate;
  $("rateValue").textContent = state.minRate + "%";
  $("search").value = state.query;
  $("saveOpen").disabled = !p;
  $("rankTitle").textContent = state.classes.length === 1 ? "单班困难题" : "共性困难题";
  page = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  drawFilters();
  drawMetrics();
  drawRank();
  drawClasses(p);
  drawFollow();
  $("paperFigures").href = "figures.html?" + encodeSelection(state, scope, index.version);
  drawFlow($("flow"), evidence, state);
  drawAnalysis();
  drawStory();
}

function drawFilters() {
  $("classLabel").textContent = state.classes.length + " / " + index.classes.length + " 个班级";
  const box = area("classes");
  const tools = box.selectAll(".class-tools").data([null]).join("div").attr("class", "class-tools");
  tools
    .selectAll("button")
    .data([
      ["全选", index.classes],
      ["清空", []],
    ])
    .join("button")
    .text((d) => d[0])
    .on("click", (_, d) => {
      page = 0;
      edit({ classes: [...d[1]] });
    });
  const labels = box
    .selectAll("label")
    .data(index.classes, (id) => id)
    .join((enter) => {
      const label = enter.append("label").attr("class", "class-choice");
      label.append("input").attr("type", "checkbox");
      label.append("span");
      return label;
    });
  labels
    .select("input")
    .property("checked", (id) => state.classes.includes(id))
    .on("change", function (_, id) {
      const selected = new Set(state.classes);
      if (this.checked) selected.add(id);
      else selected.delete(id);
      page = 0;
      edit({ classes: [...selected].sort((a, b) => a - b) });
    });
  labels.select("span").text((id) => "班级 " + id);
}

function drawMetrics() {
  const items = [
    [
      "当前学生",
      summary.studentCount,
      "M3 18c0-4 3-6 7-6s7 2 7 6 M13 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M16 4c4 0 4 6 0 6M17 13q4 0 4 5",
    ],
    ["纳入练习", summary.count, "M3 4h7l2 2 2-2h7v14h-7l-2 2-2-2H3z M12 6v14"],
    [
      state.classes.length === 1 ? "单班困难题" : "共性困难题",
      ranked.length,
      "M3 19V9 M10 19V4 M17 19v-7 M2 20h20",
    ],
  ];
  const cells = clear("metrics").selectAll("div").data(items).join("div").attr("class", "metric");
  cells
    .append("svg")
    .attr("viewBox", "0 0 24 24")
    .attr("aria-hidden", "true")
    .append("path")
    .attr("d", (d) => d[2])
    .attr("fill", "none")
    .attr("stroke", "currentColor")
    .attr("stroke-width", 1.7)
    .attr("stroke-linecap", "round");
  const txt = cells.append("div");
  txt.append("small").text((d) => d[0]);
  txt.append("strong").text((d) => fmt(d[1]));
}

function bar(node, fraction, color = "#49967a", css = "bar-svg") {
  const svg = node
    .append("svg")
    .attr("class", css)
    .attr("viewBox", "0 0 100 8")
    .attr("preserveAspectRatio", "none")
    .attr("aria-hidden", "true");
  svg.append("rect").attr("width", 100).attr("height", 8).attr("rx", 3).attr("fill", "#e7ede8");
  svg
    .append("rect")
    .attr("width", Math.max(0, Math.min(1, fraction)) * 100)
    .attr("height", 8)
    .attr("rx", 3)
    .attr("fill", color);
}

function drawRank() {
  const box = clear("rankRows");
  if (!filtered.length) empty(box, "没有符合条件的题目。可以降低门槛、清除搜索或多选几个班级。");
  $("matrixMetric").value = state.matrixMetric;
  const metric = state.matrixMetric || "affected";
  const metricName = {
    affected: "未独立首答正确",
    firstIncorrect: "先作答且答错",
    hintFirst: "先请求提示",
    stepsFirst: "先请求分步",
  }[metric];
  const table = box.append("table").attr("class", "problem-matrix");
  const head = table.append("thead").append("tr");
  head.append("th").text("起点题目");
  for (const id of state.classes) head.append("th").text("班 " + id);
  head.append("th").text("达标 / 可比班");
  head.append("th").text("涉及学生");
  const body = table.append("tbody");
  for (const r of filtered.slice(page * pageSize, (page + 1) * pageSize)) {
    const row = body.append("tr").attr("class", r.p.id === state.problem ? "selected" : "");
    const choose = () =>
      edit({ problem: r.p.id, traceSkill: state.skill || state.traceSkill, group: "all" });
    row
      .append("th")
      .append("button")
      .attr("data-problem", r.p.id)
      .attr("aria-pressed", r.p.id === state.problem)
      .text("#" + r.p.id)
      .on("click", choose);
    for (const id of state.classes) {
      const cell = r.p.cells.get(id),
        n = cell?.students.size || 0,
        k = cell?.[metric]?.size || 0;
      const eligible = n >= state.minN;
      const btn = row
        .append("td")
        .append("button")
        .attr("class", "heat-cell" + (!eligible ? " low-sample" : ""))
        .attr("data-cell", r.p.id + "/" + id)
        .style("background", n ? d3.interpolateRgb("#eff5f2", "#b76e48")((k / n) * 0.88) : "#f2f4f5")
        .style("color", n && k / n > 0.65 ? "#fff" : "#273b36")
        .attr(
          "title",
          "题 " +
            r.p.id +
            " · 班 " +
            id +
            " · " +
            metricName +
            " " +
            k +
            "/" +
            n +
            (!eligible ? " · 参与人数不足" : ""),
        )
        .on("click", choose);
      btn.append("strong").text(n ? k + " / " + n : "—");
      btn.append("small").text(n ? pct(k / n) + (!eligible ? " · 少量" : "") : "无记录");
    }
    row
      .append("td")
      .attr("class", "matrix-total")
      .text(r.classes.length + " / " + r.eligible);
    row
      .append("td")
      .attr("class", "matrix-total")
      .text(r.affected + " 人");
  }
  const pages = clear("pages");
  pages
    .append("span")
    .text(
      filtered.length
        ? page * pageSize +
            1 +
            "–" +
            Math.min((page + 1) * pageSize, filtered.length) +
            " / " +
            filtered.length +
            " 题"
        : "0 题",
    );
  for (const [label, dir, off] of [
    ["上一页", -1, page === 0],
    ["下一页", 1, (page + 1) * pageSize >= filtered.length],
  ]) {
    pages
      .append("button")
      .attr("disabled", off ? true : null)
      .text(label)
      .on("click", () => {
        page += dir;
        drawRank();
      });
  }
}

function drawClasses(p) {
  $("activeProblem").textContent = p ? "题 " + p.id : "未选题";
  const box = clear("classChart");
  $("classFoot").textContent = "";
  if (!p) return empty(box, "选择一道题后查看各班情况。");
  const cells = state.classes
    .map((id) => {
      const c = p.cells.get(id);
      return { id, n: c?.students.size || 0, k: c?.affected.size || 0 };
    })
    .sort((a, b) => (b.n ? b.k / b.n : -1) - (a.n ? a.k / a.n : -1) || a.id - b.id);
  const legend = box.append("div").attr("class", "legend");
  legend.append("i").attr("class", "swatch");
  legend.append("span").text("未独立首答正确人数 / 做过该题人数");
  const w = 475,
    top = 25,
    step = 32,
    x = d3.scaleLinear().domain([0, 1]).range([66, 365]);
  const svg = box
    .append("div")
    .attr("class", "chart-scroll")
    .append("svg")
    .attr("class", "class-chart")
    .attr("viewBox", "0 0 " + w + " " + (top + cells.length * step + 4))
    .attr("role", "img")
    .attr("aria-label", "各班未独立首答正确比例");
  for (const tick of [0, 0.25, 0.5, 0.75, 1])
    svg
      .append("text")
      .attr("x", x(tick))
      .attr("y", 12)
      .attr("text-anchor", "middle")
      .attr("fill", "#6c7e76")
      .attr("font-size", 10)
      .text(pct(tick));
  const g = svg
    .selectAll("g")
    .data(cells)
    .join("g")
    .attr("transform", (_, i) => "translate(0," + (top + i * step) + ")");
  g.append("text")
    .attr("y", 14)
    .text((d) => d.id);
  g.append("rect")
    .attr("x", x(0))
    .attr("y", 3)
    .attr("width", x(1) - x(0))
    .attr("height", 13)
    .attr("rx", 3)
    .attr("fill", "#f1f0e9");
  g.append("rect")
    .attr("x", x(0))
    .attr("y", 3)
    .attr("width", (d) => (d.n ? x(d.k / d.n) - x(0) : 0))
    .attr("height", 13)
    .attr("rx", 3)
    .attr("fill", (d) => (d.n >= state.minN && d.k / d.n >= state.minRate / 100 ? "#b9754e" : "#b4c2b8"));
  g.append("text")
    .attr("x", w - 2)
    .attr("y", 14)
    .attr("text-anchor", "end")
    .text((d) => (d.n ? d.k + "/" + d.n + " · " + pct(d.k / d.n) : "无记录"));
  svg
    .append("line")
    .attr("x1", x(state.minRate / 100))
    .attr("x2", x(state.minRate / 100))
    .attr("y1", 18)
    .attr("y2", top + cells.length * step - 8)
    .attr("stroke", "#6d6551")
    .attr("stroke-dasharray", "3 3");
  const affected = new Set(evidence.filter((d) => !d.a.correct).map((d) => d.a.student));
  $("classFoot").textContent =
    "虚线为 " +
    state.minRate +
    "% 门槛，灰色表示未达筛查条件。追踪范围内 " +
    affected.size +
    " / " +
    evidence.length +
    " 名学生未独立首答正确。";
}

function drawFollow() {
  options(
    $("traceSkill"),
    currentSkills.length ? currentSkills.map((s) => [s, skillName(s)]) : [[0, "缺少知识点标签"]],
    state.traceSkill,
  );
  const byGroup = d3.group(evidence, (d) => d.group);
  byGroup.set("all", evidence);
  options(
    $("sourceGroup"),
    [["all", "全部起点行为"], ...Object.entries(groups)].map(([id, label]) => [
      id,
      label + " · " + (byGroup.get(id)?.length || 0) + " 人",
    ]),
    state.group,
  );
  const box = clear("groups");
  box
    .append("p")
    .attr("class", "footnote group-caption")
    .text("条长为后续首答正确率；分母仅含有后续记录的学生。");
  for (const [id, label] of [["all", "全部起点行为"], ...Object.entries(groups)]) {
    const cohort = byGroup.get(id);
    if (!cohort) continue;
    const n = cohort.filter((e) => e.next).length,
      k = d3.sum(cohort, (e) => e.next?.correct || 0);
    const btn = box
      .append("button")
      .attr("data-group", id)
      .attr("class", "group-row" + (state.group === id ? " selected" : ""))
      .attr("aria-pressed", state.group === id)
      .on("click", () => edit({ group: id, target: "all", outcome: "all", student: 0 }));
    btn.append("span").text(label);
    bar(btn, n ? k / n : 0);
    btn
      .append("span")
      .attr("class", "row-value")
      .text(n ? k + " / " + n : "无后续");
    btn.attr("title", "起点 " + cohort.length + " 人，缺少后续 " + (cohort.length - n) + " 人");
  }
  const selected = byGroup.get(state.group) || [],
    observed = selected.filter((e) => e.next);
  const byTarget = [...d3.group(observed, (e) => e.next.problem)].sort(
    (a, b) => b[1].length - a[1].length || a[0] - b[0],
  );
  const missing = selected.length - observed.length;
  box
    .append("p")
    .attr("class", "footnote")
    .text(
      selected.length
        ? "所选行为共 " +
            selected.length +
            " 人，有后续 " +
            observed.length +
            " 人，" +
            (state.traceSkill ? "无后续记录 " : "因缺技能标签无法追踪 ") +
            missing +
            " 人。"
        : "暂无可追踪的学生。",
    );
  const choices = [["all", "全部学生"], ...byTarget.map(([id]) => [String(id), "题 " + id])];
  if (missing) choices.push(["none", "无可配对记录"]);
  if (!choices.some((c) => c[0] === state.target))
    choices.push([state.target, (state.target === "none" ? "无可配对记录" : "题 " + state.target) + " · 0 人"]);
  options($("target"), choices, state.target);
  const targets = clear("targets");
  if (!byTarget.length) empty(targets, "当前分组没有可配对的后续题。");
  for (const [id, rows] of byTarget) {
    const k = d3.sum(rows, (e) => e.next.correct);
    const btn = targets
      .append("button")
      .attr("class", "target-row" + (state.target === String(id) ? " selected" : ""))
      .attr("data-target", id)
      .on("click", () => edit({ target: String(id), student: 0 }));
    btn.append("span").text("题 " + id);
    bar(btn, k / rows.length, "#638a99");
    btn
      .append("span")
      .attr("class", "row-value")
      .text(k + " / " + rows.length + " 首答正确");
  }
  analysis = buildAnalysis(index, state);
  const selectedIds = new Set(analysis.paths.map((p) => p.student));
  if (!selectedIds.has(state.compareStudent)) state.compareStudent = 0;
  drawStudents(evidence.filter((e) => selectedIds.has(e.a.student)));
}

function drawStudents(rows) {
  if (!rows.some((e) => e.a.student === state.student)) state.student = 0;
  options(
    $("student"),
    rows.length
      ? [
          [0, "选择一名学生"],
          ...rows.map((e) => [
            e.a.student,
            e.a.student + " · " + (e.next ? (e.next.correct ? "后续首答正确" : "后续仍未成功") : "无后续"),
          ]),
        ]
      : [[0, "没有匹配记录"]],
    state.student,
  );
  const selected = rows.find((e) => e.a.student === state.student);
  $("outcome").value = state.outcome;
  $("peerScope").value = state.peerScope;
  $("openTeeth").value = state.openTeeth;
  drawPeerPath($("peerPath"), index, selected, state);
  $("evidenceCount").textContent = rows.length + " 人";
  $("studentInfo").textContent = selected
    ? "班级 " + selected.a.classId + " · " + groups[selected.group]
    : "";
  $("studentInfo").className = "student-info";
  const box = clear("records");
  if (!selected) return empty(box, "请调整班级或题目条件。");
  const pair = box.append("div").attr("class", "record-pair");
  for (const [title, e] of [
    ["起点练习", selected.a],
    ["下一道同知识点异题", selected.next],
  ]) {
    const card = pair.append("div").attr("class", "record");
    card.append("small").text(title);
    if (!e) {
      card.append("p").text("无可配对记录");
      continue;
    }
    card
      .append("b")
      .text(
        "#" +
          e.problem +
          " · " +
          (e.correct ? "首答正确" : e.action === 1 ? "先求提示" : e.action === 2 ? "先求分步" : "首答错误"),
      );
    card.append("p").text(e.hints + " 次提示 · " + e.attempts + " 次提交");
    card.append("small").text("order_id " + e.order);
  }
}

function drawAnalysis() {
  $("horizon").value = state.horizon;
  $("expandGraph").textContent = state.expanded ? "收起为主要题目" : "展开全部题目";
  const trail = clear("cohortTrail");
  analysis.stages.forEach((stage, i) => {
    if (i) trail.append("span").attr("aria-hidden", "true").attr("class", "trail-separator").text("›");
    const button = trail
      .append("button")
      .attr("data-stage", stage.key)
      .on("click", () => edit(stage.reset));
    button.append("span").text(stage.label);
    button.append("b").text(stage.n + " 人");
  });
  drawQuestionFlow($("questionFlow"), { analysis, state, onChange: edit });
  drawSequenceRows($("sequenceRows"), { analysis, state, onChange: edit });
  const box = clear("insight"),
    n = analysis.paths.length;
  const next = analysis.paths.filter((p) => p.events[1]);
  const success = next.filter((p) => p.events[1].correct === 1).length;
  box
    .append("div")
    .attr("class", "insight-number")
    .html("<strong>" + n + "</strong><span>名学生在当前选择中</span>");
  const description = state.problem
    ? "题 " +
      state.problem +
      " · " +
      (groups[state.group] || "全部起点行为") +
      "。" +
      (next.length
        ? "这批学生中，下一题首答正确 " + success + " / " + next.length + " 人。"
        : "这批学生没有可配对的后续题。")
    : "当前条件没有可分析的题目。";
  box.append("p").attr("class", "insight-copy").text(description);
  const coverage = box.append("div").attr("class", "coverage-grid");
  analysis.coverage.observedByStep.forEach((count, step) => {
    const item = coverage.append("div");
    item.append("small").text(step ? "后续 " + step : "起点");
    item.append("b").text(count + " 人");
    if (step) item.append("small").text("无记录 " + analysis.coverage.unobservedByStep[step]);
  });
  box.append("p").attr("class", "footnote").text("可见的先后变化用于发现复查线索，不代表提示的因果效果。");
  const patterns = clear("patterns");
  patterns
    .append("p")
    .attr("class", "pattern-context")
    .text("按后续条件选出的 " + analysis.outcomes.n + " 人分组");
  const max = Math.max(1, ...analysis.outcomes.patterns.map((p) => p.n));
  for (const p of analysis.outcomes.patterns) {
    const btn = patterns
      .append("button")
      .attr("class", "pattern-row" + (state.pattern === p.pattern ? " selected" : ""))
      .attr("data-pattern", p.pattern)
      .attr("aria-pressed", state.pattern === p.pattern)
      .attr("aria-label", "后续模式 " + p.pattern + "，" + p.n + " 人")
      .on("click", () =>
        edit({
          pattern: state.pattern === p.pattern ? "all" : p.pattern,
          horizon: 3,
          student: 0,
          compareStudent: 0,
        }),
      );
    const marks = btn.append("span").attr("class", "pattern-marks");
    [...p.pattern].forEach((c) =>
      marks
        .append("i")
        .attr("class", c === "1" ? "correct" : c === "0" ? "affected" : "unknown")
        .text(c === "1" ? "●" : c === "0" ? "○" : "—"),
    );
    const track = btn.append("span").attr("class", "pattern-bar");
    track.append("i").style("width", (p.n / max) * 100 + "%");
    btn.append("b").text(p.n);
  }
  if (!analysis.outcomes.patterns.length)
    patterns.append("p").attr("class", "empty").text("没有匹配的学生。");
  if (state.outcome === "success" && analysis.outcomes.n) {
    const note = patterns.append("div").attr("class", "pattern-summary");
    note
      .append("p")
      .text(
        "三题均首答正确 " +
          analysis.outcomes.sustainedN +
          " 人；已观测到再次未成功 " +
          analysis.outcomes.recurringN +
          " 人。",
      );
    note
      .append("button")
      .attr("class", "text-button")
      .text("只看再次未成功者")
      .on("click", () => edit({ pattern: "recurring", horizon: 3, student: 0, compareStudent: 0 }));
  }
  $("clearPattern").disabled = state.pattern === "all";
  $("saveSide").disabled = !state.problem;
  $("storyCount").textContent = book.length + " 个已保存节点 · 支持 JSON 交接";
  $("exportStories").textContent = book.length ? "导出故事" : "导出当前观察";
}

const caseSteps = [
  {
    note: "题 61117 在这五个班都达到筛查门槛。90 人中有 56 人未独立首答正确。",
    changes: { group: "all" },
    section: ".top-grid",
  },
  {
    note: "23 人先答错并在题内请求过提示。他们都有后续同知识点异题，13 人的后续首答正确。",
    changes: { group: defaultGroup },
    section: ".follow",
  },
  {
    note: "有 3 人的下一道同知识点题都是 61103，其中 2 人首答正确。学生 80228 在起点请求了 5 次提示，后续题首答正确。",
    changes: { group: defaultGroup, target: "61103", student: 80228, compareStudent: 81896, horizon: 3 },
    section: ".sequence-card",
  },
  {
    note: "学生 81896 在起点同样请求了 5 次提示，但在 61103 上仍然首答错误，整题提交了 10 次。",
    changes: { group: defaultGroup, target: "61103", student: 81896, compareStudent: 79481, horizon: 3 },
    section: ".sequence-card",
  },
  {
    note: "明确返回全部后续题。23 名先答错且请求过提示者中，13 人下一题首答正确；这 13 人都有三题记录，4 人三题均成功，9 人又出现未独立首答正确。",
    changes: { group: defaultGroup, target: "all", outcome: "success", horizon: 3, student: 79481 },
    section: ".analysis-workspace",
  },
  {
    note: "聚焦这 9 名再次未独立首答正确的学生。查看具体题号和提示、提交记录，找到需要继续复查的学习经历。",
    changes: { group: defaultGroup, outcome: "success", pattern: "recurring", horizon: 3 },
    section: ".sequence-card",
  },
];

function drawStory() {
  $("story").hidden = !playback;
  const box = clear("story");
  if (!playback) return;
  const { type, i } = playback,
    items = type === "demo" ? caseSteps : book;
  const head = box.append("div").attr("class", "story-head");
  head.append("h2").text("故事回放");
  const select = head
    .append("select")
    .attr("aria-label", "回放内容")
    .on("change", function () {
      play(this.value, 0);
    });
  options(
    select.node(),
    book.length
      ? [
          ["demo", "五班求助案例"],
          ["saved", "我的节点 · " + book.length],
        ]
      : [["demo", "五班求助案例"]],
    type,
  );
  head
    .append("span")
    .attr("class", "chip")
    .text(i + 1 + " / " + items.length);
  const nav = head.append("div").attr("class", "story-actions");
  for (const [caption, dir, off] of [
    ["上一步", -1, i === 0],
    ["下一步", 1, i === items.length - 1],
  ]) {
    nav
      .append("button")
      .attr("disabled", off ? true : null)
      .text(caption)
      .on("click", () => play(type, i + dir));
  }
  nav
    .append("button")
    .text("结束回放")
    .on("click", () => {
      playback = null;
      drawStory();
    });
  box.append("p").text(items[i].note);
  const destination = type === "demo" ? caseSteps[i].section : ".analysis-workspace";
  box
    .append("button")
    .attr("class", "text-button")
    .text("定位对应视图")
    .on("click", () =>
      document.querySelector(destination).scrollIntoView({ behavior: "smooth", block: "center" }),
    );
}

async function play(type, i) {
  const item = (type === "demo" ? caseSteps : book)[i];
  if (!item) return;
  const desired = type === "demo" ? "demo" : item.scope;
  if (scope !== desired && !(await loadDataset(desired))) return;
  if (type === "saved" && item.version !== index.version) {
    $("status").textContent = "该节点的数据版本与当前文件不同，请恢复原数据后回放。";
    return;
  }
  if (type === "saved" && item.analysisVersion && item.analysisVersion !== ANALYSIS_VERSION) {
    $("status").textContent = "该故事使用不同的分析口径版本，无法直接回放。";
    return;
  }
  state =
    type === "demo"
      ? { ...defaults(exampleClasses), ...item.changes }
      : { ...defaults(index.classes), ...structuredClone(item.state) };
  page = 0;
  playback = { type, i };
  render();
  const position = filtered.findIndex((r) => r.p.id === state.problem);
  if (position >= 0) {
    page = Math.floor(position / pageSize);
    drawRank();
  }
  $("status").textContent =
    type === "saved" && item.legacy ? "正在回放旧版下一题故事，未套用三题结局条件。" : "";
  if (type === "saved" && !item.legacy && item.evidence?.studentIds) {
    const expected = [...item.evidence.studentIds].sort((a, b) => a - b);
    const actual = analysis.paths.map((p) => p.student).sort((a, b) => a - b);
    if (JSON.stringify(expected) !== JSON.stringify(actual))
      $("status").textContent = "回放成员与保存的证据不一致，请核对故事数据与分析版本。";
  }
}

$("dataset").onchange = async (e) => {
  playback = null;
  drawStory();
  await loadDataset(e.target.value);
};
$("skill").onchange = (e) => {
  page = 0;
  edit({ skill: Number(e.target.value), target: "all", student: 0 });
};
$("minN").onchange = (e) => {
  page = 0;
  edit({ minN: Math.max(1, Math.min(10000, Math.floor(Number(e.target.value) || 1))) });
};
$("minRate").oninput = (e) => {
  page = 0;
  edit({ minRate: Number(e.target.value) });
};
$("search").oninput = (e) => {
  page = 0;
  edit({ query: e.target.value });
};
$("traceSkill").onchange = (e) => edit({ traceSkill: Number(e.target.value), target: "all", student: 0 });
$("target").onchange = (e) => edit({ target: e.target.value, student: 0 });
$("student").onchange = (e) => edit({ student: Number(e.target.value) });
$("outcome").onchange = (e) => edit({ outcome: e.target.value, student: 0 });
$("sourceGroup").onchange = (e) => edit({ group: e.target.value });
$("matrixMetric").onchange = (e) => edit({ matrixMetric: e.target.value });
$("horizon").onchange = (e) => edit({ horizon: Number(e.target.value) });
$("expandGraph").onclick = () => edit({ expanded: !state.expanded });
$("clearPattern").onclick = () => edit({ pattern: "all", student: 0, compareStudent: 0 });
$("clearPathFilters").onclick = () =>
  edit({ target: "all", outcome: "all", pattern: "all", student: 0, compareStudent: 0 });
$("demoOverview").onclick = async () => {
  await play("demo", 0);
  document.querySelector(".overview-card").scrollIntoView({ behavior: "smooth", block: "start" });
};
$("demoSplit").onclick = async () => {
  await play("demo", 2);
  $("questionPanel").scrollIntoView({ behavior: "smooth", block: "start" });
};
$("demoSustain").onclick = async () => {
  await play("demo", 4);
  $("questionPanel").scrollIntoView({ behavior: "smooth", block: "start" });
};
$("peerScope").onchange = (e) => edit({ peerScope: e.target.value });
$("openTeeth").oninput = (e) => edit({ openTeeth: Number(e.target.value) });
document.querySelector("main").addEventListener("lens-select", (e) => edit(e.detail));
$("reset").onclick = () => {
  if (index) {
    page = 0;
    edit(defaults(index.classes));
  }
};
$("storyOpen").onclick = () => {
  if (index) {
    play("demo", 0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};
$("saveOpen").onclick = () => {
  if (state?.problem) {
    $("note").value = $("insight").querySelector(".insight-copy")?.textContent || "";
    $("noteDialog").showModal();
  }
};
$("saveSide").onclick = () => $("saveOpen").click();
$("cancelNote").onclick = () => $("noteDialog").close();
$("noteForm").onsubmit = (e) => {
  e.preventDefault();
  const note = $("note").value.trim();
  if (!note) return;
  try {
    const snapshot = buildStorySnapshot({
      scope,
      version: index.version,
      state,
      note,
      evidence: analysis.paths,
    });
    const next = [...book, snapshot];
    localStorage.setItem(bookKey, serializeStories(next));
    book = next;
    $("noteDialog").close();
    playback = { type: "saved", i: book.length - 1 };
    drawStory();
    drawAnalysis();
    $("status").textContent = "";
  } catch {
    $("noteDialog").close();
    $("status").textContent = "浏览器未能保存节点，请检查本地存储空间或浏览器权限。";
  }
};
$("exportStories").onclick = () => {
  try {
    const nodes = book.length
      ? book
      : [
          buildStorySnapshot({
            scope,
            version: index.version,
            state,
            note: $("insight").querySelector(".insight-copy")?.textContent || "当前观察",
            evidence: analysis.paths,
          }),
        ];
    const blob = new Blob([serializeStories(nodes)], { type: "application/json" });
    const url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = "learning-lens-stories.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    $("status").textContent = "已导出 " + nodes.length + " 个故事节点，包含筛选与证据 ID。";
  } catch (error) {
    $("status").textContent = error.message;
  }
};
$("importStories").onclick = () => $("storyFile").click();
$("storyFile").onchange = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw Error("故事文件请保持在 2 MB 以内。");
    const incoming = parseStories(await file.text());
    if (!incoming.length) throw Error("文件中没有故事节点。");
    const next = [...book, ...incoming];
    const serialized = serializeStories(next);
    const first = book.length;
    localStorage.setItem(bookKey, serialized);
    book = next;
    await play("saved", first);
    drawAnalysis();
    if (!$("status").textContent)
      $("status").textContent = "已导入 " + incoming.length + " 个节点并恢复第一条观察。";
  } catch (error) {
    $("status").textContent = error.message;
  }
  event.target.value = "";
};
document.addEventListener("click", (e) => {
  if (!e.composedPath().includes($("classPicker"))) $("classPicker").open = false;
});
loadDataset(new URLSearchParams(location.search).get("scope") === "full" ? "full" : "demo");
