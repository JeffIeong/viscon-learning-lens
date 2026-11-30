import { groups, indexData, overview, rankProblems, trace } from "./model.js";
import { drawFlow, drawPeerPath, outcomeOf } from "./path-views.js";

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
const pageSize = 6;
const exampleClasses = [12340, 12438, 12542, 13241, 13804];
const defaultGroup = "incorrectThenHint";
const bookKey = "learning-lens.story.v1";
let index, scope, state, summary, ranked, filtered, evidence, currentSkills;
let overviewKey,
  rankingKey,
  traceKey,
  page = 0,
  loadTicket = 0;
let book = [],
  playback = null;
try {
  const stored = JSON.parse(localStorage.getItem(bookKey) || "[]");
  if (Array.isArray(stored)) book = stored.filter((s) => s && s.state && typeof s.note === "string");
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
    group: defaultGroup,
    outcome: "all",
    peerScope: "class",
    openTeeth: 7,
    peerOrder: 0,
    target: "all",
    student: 0,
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
    overviewKey = rankingKey = traceKey = null;
    page = 0;
    $("dataset").value = scope;
    options($("skill"), [[0, "全部知识点"], ...index.skills.map((s) => [s, skillName(s)])], 0);
    $("status").textContent = "";
    render();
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
  $("paperFigures").href = "figures.html?" + new URLSearchParams({
    scope, classes:state.classes.join(","), problem:state.problem, skill:state.traceSkill, student:state.student
  });
  drawFlow($("flow"), evidence, state);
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
  for (const r of filtered.slice(page * pageSize, (page + 1) * pageSize)) {
    const btn = box
      .append("button")
      .attr("class", "rank-grid rank-row" + (r.p.id === state.problem ? " selected" : ""))
      .attr("aria-pressed", r.p.id === state.problem)
      .attr("data-problem", r.p.id)
      .on("click", () =>
        edit({ problem: r.p.id, traceSkill: state.skill, group: defaultGroup, target: "all", student: 0 }),
      );
    btn.append("b").text("#" + r.p.id);
    const middle = btn.append("span").attr("class", "rank-bar");
    bar(middle, r.classes.length / r.eligible);
    middle.append("span").text(r.classes.length + " / " + r.eligible);
    btn.append("span").text(r.affected + " 人");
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
  if (!byGroup.has(state.group)) state.group = Object.keys(groups).find((g) => byGroup.has(g)) || "";
  const box = clear("groups");
  box
    .append("p")
    .attr("class", "footnote group-caption")
    .text("条长为后续首答正确率；分母仅含有后续记录的学生。");
  for (const [id, label] of Object.entries(groups)) {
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
  if (!choices.some((c) => c[0] === state.target)) state.target = "all";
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
  drawStudents(
    selected.filter(
      (e) =>
        (state.target === "all" || (e.next ? String(e.next.problem) : "none") === state.target) &&
        (state.outcome === "all" || outcomeOf(e) === state.outcome),
    ),
  );
}

function drawStudents(rows) {
  if (!rows.some((e) => e.a.student === state.student)) state.student = rows[0]?.a.student || 0;
  options(
    $("student"),
    rows.length
      ? rows.map((e) => [
          e.a.student,
          e.a.student + " · " + (e.next ? (e.next.correct ? "后续首答正确" : "后续仍未成功") : "无后续"),
        ])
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

const caseSteps = [
  {
    note: "题 61117 在这五个班都达到筛查门槛。90 人中有 56 人未独立首答正确。",
    changes: {},
    section: ".top-grid",
  },
  {
    note: "23 人先答错并在题内请求过提示。他们都有后续同知识点异题，13 人的后续首答正确。",
    changes: {},
    section: ".follow",
  },
  {
    note: "有 3 人的下一道同知识点题都是 61103，其中 2 人首答正确。学生 80228 在起点请求了 5 次提示，后续题首答正确。",
    changes: { target: "61103", student: 80228 },
    section: ".evidence-grid",
  },
  {
    note: "学生 81896 在起点同样请求了 5 次提示，但在 61103 上仍然首答错误，整题提交了 10 次。",
    changes: { target: "61103", student: 81896 },
    section: ".evidence-grid",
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
  const destination = type === "demo" ? caseSteps[i].section : ".evidence-grid";
  box
    .append("button")
    .attr("class", "text-button")
    .text("定位对应视图 ↓")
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
  $("status").textContent = "";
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
    $("note").value = "";
    $("noteDialog").showModal();
  }
};
$("cancelNote").onclick = () => $("noteDialog").close();
$("noteForm").onsubmit = (e) => {
  e.preventDefault();
  const note = $("note").value.trim();
  if (!note) return;
  const next = [...book, { scope, version: index.version, state: structuredClone(state), note }];
  try {
    localStorage.setItem(bookKey, JSON.stringify(next));
    book = next;
    $("noteDialog").close();
    playback = { type: "saved", i: book.length - 1 };
    drawStory();
    $("status").textContent = "";
  } catch {
    $("noteDialog").close();
    $("status").textContent = "浏览器未能保存节点，请检查本地存储空间或浏览器权限。";
  }
};
document.addEventListener("click", (e) => {
  if (!e.composedPath().includes($("classPicker"))) $("classPicker").open = false;
});
loadDataset("demo");
