import { indexData } from "./model.js";
import { aggregateDomains, getDomainDetail, DOMAIN_DEFINITIONS, skillInfo } from "./domain-model.js";
import { drawDomainMatrix, drawDomainTreemap, colorForRate } from "./domain-charts.js";

const $ = (id) => document.getElementById(id);
const labels = {
  affected: "未独立首答正确",
  firstIncorrect: "先作答且答错",
  hintFirst: "先请求提示",
  stepsFirst: "先请求分步",
};
const fmt = (n) => n.toLocaleString("zh-CN");
const pct = (n) => (n == null ? "—" : (100 * n).toFixed(1) + "%");
const clear = (id) => d3.select($(id)).selectAll("*").remove();
const motion = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");
let index,
  overview,
  detail,
  ticket = 0,
  scope = "demo";
let state = {
  classes: [],
  metric: "affected",
  view: "matrix",
  domain: null,
  level: "domains",
  skill: "all",
  minN: 10,
  query: "",
  sort: "count",
  page: 0,
  classPage: 0,
  question: null,
};
const pageSize = 8,
  classPageSize = 12;
const query = new URLSearchParams(location.search);
// Old shared story links still open their original explorer.
if (query.has("problem")) location.replace("explorer.html" + location.search);

async function load(next) {
  const current = ++ticket;
  $("status").textContent = "正在读取" + (next === "full" ? "全量数据并汇总领域…" : "五班案例…");
  try {
    const response = await fetch("data/" + next + ".json");
    if (!response.ok)
      throw Error(
        next === "full"
          ? "未找到全量数据，请先在项目目录运行 python build_data.py。"
          : "无法读取案例数据，请使用本地 HTTP 服务打开。",
      );
    const data = await response.json();
    if (current !== ticket) return;
    if (data.scope !== next) throw Error("数据范围与文件不一致。");
    index = indexData(data);
    scope = next;
    state = {
      ...state,
      classes: [...index.classes],
      domain: null,
      level: "domains",
      skill: "all",
      page: 0,
      classPage: 0,
      question: null,
      query: "",
    };
    $("dataset").value = scope;
    $("questionSearch").value = "";
    $("status").textContent = "";
    render();
    drawMapping();
  } catch (error) {
    if (current === ticket) {
      $("status").textContent = error.message;
      $("dataset").value = scope;
    }
  }
}
function change(patch) {
  if (!index) return;
  if ("classes" in patch) patch = { classPage: 0, page: 0, question: null, ...patch };
  if ("skill" in patch || "query" in patch || "sort" in patch)
    patch = { page: 0, question: null, ...patch };
  Object.assign(state, patch);
  render();
}
function selectDomain(id) {
  change({ domain: id, level: "domains", skill: "all", page: 0, question: null, query: "" });
  $("questionSearch").value = "";
}
function render() {
  overview = aggregateDomains(index, state.classes);
  detail = state.domain
    ? getDomainDetail(index, state.classes, state.domain, { metric: state.metric, sort: state.sort })
    : null;
  $("metric").value = state.metric;
  $("minN").value = state.minN;
  $("classLabel").textContent = state.classes.length + " / " + index.classes.length + " 个班级";
  const choices = d3.select("#classChoices").selectAll("label").data(index.classes).join("label");
  choices.each(function (id) {
    const label = d3.select(this);
    label.selectAll("*").remove();
    label
      .append("input")
      .attr("type", "checkbox")
      .attr("aria-label", "班级 " + id)
      .property("checked", state.classes.includes(id))
      .on("change", function () {
        const selected = new Set(state.classes);
        this.checked ? selected.add(id) : selected.delete(id);
        change({ classes: [...selected].sort((a, b) => a - b) });
      });
    label.append("span").text("班级 " + id);
  });
  clear("scopeStats");
  const stats = d3.select("#scopeStats");
  for (const [n, label] of [
    [overview.totals.studentN, "名学生"],
    [overview.totals.n, "条首遇记录"],
    [overview.totals.problemN, "道题目"],
    [
      overview.domains.filter((d) => d.n > 0 && !["missing", "unclassified"].includes(d.id)).length,
      "个教学领域",
    ],
  ]) {
    const item = stats.append("span");
    item.append("strong").text(fmt(n));
    item.append("span").text(label);
  }
  drawChart();
  drawInsight();
  drawQuestions();
}
function drawChart() {
  const skills = state.level === "skills" && detail;
  const rows = skills
    ? [...detail.skills].sort((a, b) => b.n - a.n || Number(a.id) - Number(b.id))
    : overview.domains;
  const max = Math.max(0, Math.ceil(state.classes.length / classPageSize) - 1);
  state.classPage = Math.min(state.classPage, max);
  const classes = state.classes.slice(
    state.classPage * classPageSize,
    (state.classPage + 1) * classPageSize,
  );
  $("chartTitle").textContent =
    (skills ? detail.domain.label + " · 知识点" : "领域") +
    (state.view === "matrix" ? " × 班级" : " · 记录规模");
  $("chartCaption").textContent =
    state.view === "matrix"
      ? "每行一个" + (skills ? "知识点" : "领域") + "，每列一个班级。点选行或单元格展开明细。"
      : "面积表示首遇记录数，颜色表示所选指标比例。点击区块查看明细。";
  $("metricLabel").textContent = labels[state.metric] + "比例";
  $("backDomains").hidden = !skills;
  $("matrixView").setAttribute("aria-pressed", state.view === "matrix");
  $("treeView").setAttribute("aria-pressed", state.view === "tree");
  $("columnPages").hidden = state.view !== "matrix" || state.classes.length <= classPageSize;
  $("classPage").textContent =
    state.classPage * classPageSize +
    1 +
    "–" +
    Math.min(state.classes.length, (state.classPage + 1) * classPageSize) +
    " / " +
    state.classes.length +
    " 班";
  $("prevClasses").disabled = state.classPage === 0;
  $("nextClasses").disabled = state.classPage === max;
  const config = {
    rows,
    classes,
    metric: state.metric,
    minN: state.minN,
    selectedId: skills
      ? state.skill === "all"
        ? undefined
        : state.skill === "missing"
          ? null
          : Number(state.skill)
      : state.domain,
    onSelect: (id) => {
      if (skills) {
        change({ skill: id == null ? "missing" : String(id) });
        $("questionSection").scrollIntoView({ behavior: motion(), block: "start" });
      } else selectDomain(id);
    },
  };
  if (!state.classes.length) {
    drawDomainMatrix($("domainChart"), { ...config, classes: [] });
  } else (state.view === "matrix" ? drawDomainMatrix : drawDomainTreemap)($("domainChart"), config);
  $("chartFoot").textContent =
    state.view === "matrix"
      ? "同一色阶 0–100% · 虚线标记少于 " + state.minN + " 条首遇记录"
      : skills
        ? "面积以知识点归属记录计，同题多知识点可重复计入；区块并非互斥占比。"
        : "面积以领域归属记录计，多领域题可重复归属；未观测类别不占面积。";
  if (state.view === "matrix" && state.classes.length > classPageSize)
    $("chartFoot").textContent += "。行合计包含全部已选班级。";
}
function drawInsight() {
  clear("domainInsight");
  const box = d3.select("#domainInsight");
  box
    .append("p")
    .attr("class", "eyebrow")
    .text(detail ? "SELECTED DOMAIN" : "READ THE MAP");
  if (!detail) {
    box.append("h2").text("从一片深色开始");
    box
      .append("p")
      .attr("class", "observation")
      .text("点选一个领域，查看它的知识点与题目。深色表示比例高，记录数帮助判断涉及规模。");
    box.append("div").attr("class", "rule");
    box.append("h3").text("指标记录较多的领域");
    const rank = box.append("div").attr("class", "domain-rank");
    [...overview.domains]
      .filter((d) => d.n)
      .sort((a, b) => b.counts[state.metric] - a.counts[state.metric])
      .slice(0, 4)
      .forEach((d) => {
        const btn = rank
          .append("button")
          .attr("data-domain-select", d.id)
          .on("click", () => selectDomain(d.id));
        btn.append("span").text(d.label);
        btn.append("small").text(fmt(d.counts[state.metric]) + " 条");
      });
    box.append("p").text("六个教学领域由官方知识点归类；未归类与未标注单列。分类表可在页底查看。");
    return;
  }
  const d = detail.domain;
  box.append("h2").text(d.label);
  box
    .append("div")
    .attr("class", "number")
    .text(pct(d.n ? d.counts[state.metric] / d.n : null));
  box
    .append("p")
    .text(labels[state.metric] + " · " + fmt(d.counts[state.metric]) + " / " + fmt(d.n) + " 条");
  const stats = box.append("div").attr("class", "micro-stats");
  for (const [n, label] of [
    [d.studentN, "涉及学生"],
    [d.problemN, "具体题目"],
    [d.skillN, "知识点"],
    [d.classN, "参与班级"],
  ]) {
    const item = stats.append("div");
    item.append("strong").text(fmt(n));
    item.append("span").text(label);
  }
  box.append("p").attr("class", "observation").text(d.description);
  box
    .append("button")
    .attr("class", "primary")
    .attr("id", "inspectSkills")
    .text(state.level === "skills" ? "返回领域矩阵" : "展开知识点矩阵")
    .on("click", () =>
      change({ level: state.level === "skills" ? "domains" : "skills", view: "matrix", skill: "all" }),
    );
  box
    .append("button")
    .attr("class", "quiet")
    .text("查看领域题目 ↓")
    .on("click", () => $("questionSection").scrollIntoView({ behavior: motion(), block: "start" }));
  box.append("p").text("比例按记录计算。班级题目构成不同，先看分布，再核查具体题。");
}
function drawQuestions() {
  $("questionSection").hidden = !detail;
  if (!detail) return;
  $("questionTitle").textContent = detail.domain.label + " · 具体题目";
  const skillOptions = [
    { id: "all", label: "全部知识点" },
    ...detail.skills.map((s) => ({ id: s.id == null ? "missing" : String(s.id), label: s.label })),
  ];
  if (!skillOptions.some((s) => s.id === state.skill)) {
    const info = skillInfo(index, state.skill === "missing" ? null : Number(state.skill));
    skillOptions.push({ id: state.skill, label: info.label + "（当前 0 记录）" });
  }
  d3.select("#skillFilter")
    .selectAll("option")
    .data(skillOptions)
    .join("option")
    .attr("value", (d) => d.id)
    .text((d) => d.label);
  $("skillFilter").value = state.skill;
  $("tableMetric").textContent = labels[state.metric];
  let rows = detail.questions.filter(
    (q) =>
      String(q.id).includes(state.query.trim()) &&
      (state.skill === "all" ||
        (state.skill === "missing" ? q.skillIds.length === 0 : q.skillIds.includes(Number(state.skill)))),
  );
  if (state.sort === "coverage") rows.sort((a, b) => b.classN - a.classN || b.k - a.k || a.id - b.id);
  $("questionCount").textContent = fmt(rows.length) + " 道题";
  state.page = Math.min(state.page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  if (!rows.some((q) => q.id === state.question)) state.question = null;
  clear("questionRows");
  const table = d3.select("#questionRows");
  for (const q of rows.slice(state.page * pageSize, (state.page + 1) * pageSize)) {
    const tr = table.append("tr");
    const cell = tr.append("td");
    cell
      .append("button")
      .attr("class", "question-link")
      .attr("data-question", q.id)
      .attr("aria-pressed", state.question === q.id)
      .text("#" + q.id)
      .on("click", () => change({ question: q.id }));
    cell.append("small").text(q.skills.map((s) => s.label).join(" · ") || "未标注知识点");
    const rate = tr.append("td").append("div").attr("class", "rate-display");
    rate
      .append("span")
      .attr("class", "rate-track")
      .append("i")
      .style("width", q.rate * 100 + "%")
      .style("background", colorForRate(q.rate));
    rate.append("span").text(pct(q.rate));
    tr.append("td").text(fmt(q.k) + " / " + fmt(q.n) + (q.n < state.minN ? " · 少量" : ""));
    tr.append("td").text(q.classN + " 班");
  }
  if (!rows.length)
    table
      .append("tr")
      .append("td")
      .attr("colspan", 4)
      .text("当前条件下没有题目。可清空题号搜索或选择其他知识点。");
  $("questionPage").textContent = rows.length
    ? state.page * pageSize +
      1 +
      "–" +
      Math.min(rows.length, (state.page + 1) * pageSize) +
      " / " +
      rows.length
    : "0 道题";
  $("prevQuestions").disabled = state.page === 0;
  $("nextQuestions").disabled = (state.page + 1) * pageSize >= rows.length;
  drawQuestionDetail(rows.find((q) => q.id === state.question));
}
function drawQuestionDetail(q) {
  clear("questionDetail");
  const box = d3.select("#questionDetail");
  if (!q) {
    box.append("p").attr("class", "eyebrow").text("QUESTION INSPECTOR");
    box.append("h3").text("选一道题，核查差异");
    box.append("p").text("这里显示各班的分子与分母。先确认问题集中在哪些题，再讨论适合它们的追踪方式。");
    return;
  }
  box.append("p").attr("class", "eyebrow").text("QUESTION INSPECTOR");
  box.append("h3").text("题 " + q.id);
  box.append("p").text(q.studentN + " 名学生 · " + q.classN + " 个班级");
  const table = box.append("table");
  const head = table.append("thead").append("tr");
  ["班级", "指标 / 首遇", "比例"].forEach((t) => head.append("th").text(t));
  const body = table.append("tbody");
  for (const classId of state.classes) {
    const cell = q.cells.get(classId);
    const tr = body.append("tr");
    tr.append("td").text(classId);
    tr.append("td").text(cell ? cell.counts[state.metric] + " / " + cell.n : "—");
    tr.append("td").text(
      cell ? pct(cell.counts[state.metric] / cell.n) + (cell.n < state.minN ? " *" : "") : "无记录",
    );
  }
  box.append("p").text("* 少于 " + state.minN + " 条首遇记录");
  box
    .append("p")
    .attr("class", "detail-foot")
    .text(
      "首答错误 " +
        q.counts.firstIncorrect +
        " · 先求提示 " +
        q.counts.hintFirst +
        " · 先求分步 " +
        q.counts.stepsFirst +
        "。",
    );
}
function drawMapping() {
  clear("mappingRows");
  const body = d3.select("#mappingRows");
  for (const d of DOMAIN_DEFINITIONS) {
    const tr = body.append("tr");
    tr.append("td").text(d.label);
    const skills = index.skills.filter((id) => skillInfo(index, id).domainId === d.id);
    tr.append("td").text(
      skills.map((id) => id + " · " + (index.names[id] || "未提供名称")).join("；") ||
        (d.id === "missing" ? "原记录不含 skill_id" : "当前数据中没有该领域的知识点"),
    );
  }
}
$("dataset").onchange = (e) => load(e.target.value);
$("metric").onchange = (e) => change({ metric: e.target.value });
$("minN").onchange = (e) =>
  change({ minN: Math.max(1, Math.min(10000, Math.floor(Number(e.target.value) || 10))) });
$("matrixView").onclick = () => change({ view: "matrix" });
$("treeView").onclick = () => change({ view: "tree" });
$("backDomains").onclick = () => change({ level: "domains", skill: "all" });
$("allClasses").onclick = () => change({ classes: [...index.classes] });
$("noClasses").onclick = () => change({ classes: [] });
$("prevClasses").onclick = () => change({ classPage: state.classPage - 1 });
$("nextClasses").onclick = () => change({ classPage: state.classPage + 1 });
$("skillFilter").onchange = (e) => change({ skill: e.target.value });
$("questionSort").onchange = (e) => change({ sort: e.target.value });
$("questionSearch").oninput = (e) => change({ query: e.target.value });
$("prevQuestions").onclick = () => change({ page: state.page - 1 });
$("nextQuestions").onclick = () => change({ page: state.page + 1 });
$("reset").onclick = () => {
  $("questionSearch").value = "";
  $("questionSort").value = "count";
  change({
    classes: [...index.classes],
    metric: "affected",
    view: "matrix",
    domain: null,
    level: "domains",
    skill: "all",
    query: "",
    sort: "count",
    minN: 10,
    page: 0,
    classPage: 0,
    question: null,
  });
};
$("showMethod").onclick = () => {
  $("method").open = true;
  $("method").scrollIntoView({ behavior: motion(), block: "start" });
};
document.addEventListener("click", (e) => {
  if (!e.composedPath().includes($("classPicker"))) $("classPicker").open = false;
});
document.querySelector(".legend-ramp").style.background =
  "linear-gradient(90deg," + d3.range(0, 1.01, 0.1).map(colorForRate).join(",") + ")";
if (!query.has("problem")) load(query.get("scope") === "full" ? "full" : "demo");
