// Question identities and individual records are preserved throughout these views.
// d3 is supplied by the page; this module does not aggregate or filter the cohort.
const C = {
  ink: "#203b33",
  muted: "#62756d",
  line: "#dce7df",
  pale: "#f5f8f5",
  green: "#287b60",
  orange: "#c47b43",
  purple: "#8470ad",
  gray: "#a5b3aa",
};
const sequencePages = new WeakMap();
const viewCss = `
.question-view {color:${C.ink};font-size:14px;line-height:1.5;min-width:0}
.question-view * {box-sizing:border-box}
.question-view .qv-note {margin:8px 0;color:${C.muted};font-size:13px}
.question-view .qv-toolbar {display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 12px}
.question-view .qv-legend {display:flex;gap:15px;flex-wrap:wrap;color:${C.muted};font-size:13px}
.question-view .qv-key {display:inline-flex;align-items:center;gap:6px}
.question-view .qv-key i {display:inline-block;width:10px;height:10px;border-radius:3px}
.question-view button {font-size:13px;line-height:1.4;padding:5px 10px;min-height:30px}
.question-view .qv-scroll {overflow:auto;border:1px solid ${C.line};border-radius:10px;background:#fff;scrollbar-gutter:stable}
.question-view svg {display:block;max-width:none;font-family:inherit}
.question-view svg text {font-size:14px;fill:${C.ink};font-family:inherit}
.question-view [role=button] {cursor:pointer}
.question-view [role=button]:focus-visible {outline:3px solid #83bca6;outline-offset:3px}
.question-view .qv-folds {display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px;font-size:13px;color:${C.muted}}
.question-view .qv-folds b {color:${C.orange};font-weight:600}
.question-view .qv-list {padding:10px 13px;border:1px solid ${C.line};border-radius:8px;margin-top:10px;background:${C.pale}}
.question-view .qv-list summary {height:auto;min-height:34px;padding:5px 8px;font-size:14px}
.question-view .qv-list-items {display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.question-view .qv-selected {border-color:${C.green};background:#e9f4ee;color:${C.green}}
.question-view .qv-compare {border-color:${C.purple};background:#f2eef8;color:#6c5598}
.question-view table {width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:14px;background:white}
.question-view th {padding:12px 10px;text-align:left;background:${C.pale};border-bottom:1px solid ${C.line};font-weight:600;color:${C.muted};font-size:13px}
.question-view td {padding:10px;border-bottom:1px solid #e7eee9;vertical-align:top;font-size:14px}
.question-view tr:last-child td {border-bottom:0}
.question-view .qv-primary-row td {background:#edf7f0}
.question-view .qv-compare-row td {background:#f3eff8}
.question-view .qv-event {min-height:68px;display:grid;gap:3px}
.question-view .qv-result {display:flex;align-items:center;gap:6px;font-size:13px}
.question-view .qv-dot {width:7px;height:7px;display:inline-block;border-radius:50%;flex:none}
.question-view .qv-badges {font-size:13px;color:${C.muted};white-space:nowrap}
.question-view .qv-student-buttons {display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}
.question-view .qv-row-meta {font-size:13px;color:${C.muted};margin-top:3px}
.question-view .qv-paging {display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;color:${C.muted};font-size:13px}
.question-view .qv-empty {padding:35px 18px;text-align:center;background:${C.pale};border:1px dashed ${C.line};border-radius:10px;color:${C.muted}}
`;

function rootFor(container, className) {
  const node =
    typeof container?.node === "function"
      ? container.node()
      : typeof container === "string"
        ? document.querySelector(container)
        : container;
  if (!node) throw new Error("找不到可视化容器。");
  const root = d3.select(node);
  root.selectAll("*").remove();
  const frame = root.append("div").attr("class", "question-view " + className);
  frame.append("style").text(viewCss);
  return { node, frame };
}
function activate(selection, handler) {
  selection
    .attr("role", "button")
    .attr("tabindex", 0)
    .on("click", handler)
    .on("keydown", function (event, datum) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handler.call(this, event, datum);
      }
    });
  return selection;
}
const count = (n) => Number(n || 0).toLocaleString("zh-CN");
const nodeId = (value) => (typeof value === "object" ? value.id : value);
const problemOf = (event) => event?.problem ?? event?.problemId;
const orderOf = (event) => event?.order ?? event?.orderId;
const stepLabel = (step) => (step === 0 ? "共同起点" : "后续第 " + step + " 题");
const memberStudent = (member) => member.studentId ?? member.student;
const resultLabel = (event) =>
  event.correct
    ? "首答正确"
    : event.action === 1
      ? "先请求提示"
      : event.action === 2
        ? "先请求分步帮助"
        : "首答未正确";
const resultColor = (event) =>
  event.correct ? C.green : event.action === 1 || event.action === 2 ? C.purple : C.orange;
function ratio(n, total) {
  return count(n) + " / " + count(total) + " 人（" + (total ? Math.round((100 * n) / total) : 0) + "%）";
}
function pathHasNode(path, node) {
  return problemOf(path?.events[node.step]) === node.problemId;
}
function eventTitle(event, path, step) {
  return [
    "学生 " + path.student + " · 班级 " + path.anchorClassId,
    stepLabel(step) + " · 题 " + problemOf(event),
    resultLabel(event),
    "提示 " + event.hints + " 次；提交 " + event.attempts + " 次",
    "记录 order_id：" + orderOf(event),
  ].join("\n");
}
function key(parent, label, color) {
  const item = parent.append("span").attr("class", "qv-key");
  item.append("i").style("background", color);
  item.append("span").text(label);
}

export function drawQuestionFlow(container, { analysis, state = {}, onChange = () => {} }) {
  const { node: containerNode, frame } = rootFor(container, "question-flow");
  const paths = analysis?.paths || [];
  const allNodes = (analysis?.graph?.nodes || []).map((n) => ({ ...n }));
  const allLinks = (analysis?.graph?.links || []).map((link) => ({
    ...link,
    source: nodeId(link.source),
    target: nodeId(link.target),
  }));
  if (!paths.length || !allNodes.length) {
    frame.append("div").attr("class", "qv-empty").text("当前条件下没有学生路径，请返回前一筛选阶段。");
    return;
  }
  const horizon = Number(state.horizon) === 3 ? 3 : 1;
  const steps = d3.range(horizon + 1);
  const primary = paths.find((p) => p.student === Number(state.student));
  const comparison = paths.find((p) => p.student === Number(state.compareStudent));
  const byStep = new Map(
    steps.map((step) => [
      step,
      allNodes.filter((n) => n.step === step).sort((a, b) => b.n - a.n || a.problemId - b.problemId),
    ]),
  );
  const visibleByStep = new Map();
  for (const step of steps) {
    const nodes = byStep.get(step);
    const pinned = nodes.filter((n) => pathHasNode(primary, n) || pathHasNode(comparison, n));
    const selected = state.expanded
      ? nodes
      : [...pinned, ...nodes.filter((n) => !pinned.includes(n))].slice(0, 8);
    visibleByStep.set(
      step,
      selected.sort((a, b) => b.n - a.n || a.problemId - b.problemId),
    );
  }
  const visible = steps.flatMap((step) => visibleByStep.get(step));
  const visibleIds = new Set(visible.map((n) => n.id));
  const toolbar = frame.append("div").attr("class", "qv-toolbar");
  const legend = toolbar.append("div").attr("class", "qv-legend");
  key(legend, "首答正确", C.green);
  key(legend, "使用提示", C.purple);
  key(legend, "多次提交", C.orange);
  if (primary) key(legend, "学生 " + primary.student, C.green);
  if (comparison) key(legend, "对比 " + comparison.student, C.purple);
  const hasFoldable = steps.some((step) => byStep.get(step).length > 8);
  if (hasFoldable)
    toolbar
      .append("button")
      .attr("type", "button")
      .attr("data-action", "expand-questions")
      .attr("aria-expanded", Boolean(state.expanded))
      .text(state.expanded ? "收起为每列 8 题" : "展开全部具体题")
      .on("click", () => onChange({ expanded: !state.expanded }));

  const cardWidth = 174,
    cardHeight = 78,
    rowGap = 16;
  const width = Math.max(
    820,
    Math.round(containerNode.getBoundingClientRect().width || 0) - 18,
    steps.length * 199 + 32,
  );
  const maxRows = d3.max(steps, (step) => visibleByStep.get(step).length) || 1;
  const height = Math.max(370, 78 + maxRows * (cardHeight + rowGap) + 24);
  const x = d3
    .scalePoint()
    .domain(steps)
    .range([24, width - cardWidth - 24]);
  const scale = Math.min(2, 58 / (d3.max(allNodes, (n) => n.n) || 1));
  const positions = new Map();
  for (const step of steps) {
    const nodes = visibleByStep.get(step);
    nodes.forEach((n, i) => {
      const y = step === 0 ? Math.min(168, (height - cardHeight) / 2) : 78 + i * (cardHeight + rowGap);
      positions.set(n.id, { ...n, x: x(step), y, portY: y + (cardHeight - n.n * scale) / 2 });
    });
  }
  const scroll = frame
    .append("div")
    .attr("class", "qv-scroll")
    .attr("tabindex", 0)
    .attr("aria-label", "具体题转移图，可滚动查看全部可见节点")
    .style("max-height", "440px");
  const svg = scroll
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "group")
    .attr("aria-label", "共同难题之后的具体题转移；流带厚度表示学生人数")
    .attr("data-student-scale", scale);
  const visibleLinks = allLinks.filter((l) => visibleIds.has(l.source) && visibleIds.has(l.target));
  const linkPositions = new Map();
  // Allocate against ALL edges so hiding a question never redistributes its students.
  for (const n of visible) {
    for (const direction of ["source", "target"]) {
      const other = direction === "source" ? "target" : "source";
      const edges = allLinks
        .filter((l) => l[direction] === n.id)
        .sort((a, b) => {
          const aY = positions.get(a[other])?.y ?? Infinity;
          const bY = positions.get(b[other])?.y ?? Infinity;
          return aY - bY || String(a[other]).localeCompare(String(b[other]));
        });
      let offset = 0;
      for (const l of edges) {
        const key = l.source + "→" + l.target;
        const p = linkPositions.get(key) || {};
        p[direction] = positions.get(n.id).portY + offset * scale;
        linkPositions.set(key, p);
        offset += l.n;
      }
    }
  }
  function ribbon(l) {
    const a = positions.get(l.source),
      b = positions.get(l.target),
      p = linkPositions.get(l.source + "→" + l.target);
    const ax = a.x + cardWidth + 3,
      bx = b.x - 3,
      mid = (ax + bx) / 2,
      h = l.n * scale;
    return `M${ax},${p.source}C${mid},${p.source} ${mid},${p.target} ${bx},${p.target}L${bx},${p.target + h}C${mid},${p.target + h} ${mid},${p.source + h} ${ax},${p.source + h}Z`;
  }
  const containsStudent = (l, student) =>
    student && (l.members || []).some((m) => Number(memberStudent(m)) === Number(student));
  const edgeLayer = svg.append("g").attr("class", "qv-edges");
  const links = edgeLayer
    .selectAll("path")
    .data(visibleLinks)
    .join("path")
    .attr("d", ribbon)
    .attr("data-link", (l) => l.source + "→" + l.target)
    .attr("data-count", (l) => l.n)
    .attr("data-linear-width", (l) => l.n * scale)
    .attr("fill", "#9abdad")
    .attr("fill-opacity", 0.33);
  links.append("title").text((l) => {
    const a = positions.get(l.source),
      b = positions.get(l.target);
    return `${stepLabel(a.step)} · 题 ${a.problemId} → ${stepLabel(b.step)} · 题 ${b.problemId}\n${ratio(l.n, a.n)}\n相邻纳入记录之间的真实连接；点击可选择其中一位学生。`;
  });
  activate(links, (event, l) => {
    const student = memberStudent(l.members?.[0] || {});
    if (student != null) onChange({ student: Number(student), compareStudent: 0 });
  });
  const highlightLayer = svg.append("g").attr("pointer-events", "none");
  for (const [path, color, dash] of [
    [primary, C.green, null],
    [comparison, C.purple, "6 3"],
  ]) {
    if (!path) continue;
    for (const l of visibleLinks.filter((edge) => containsStudent(edge, path.student))) {
      const a = positions.get(l.source),
        b = positions.get(l.target),
        p = linkPositions.get(l.source + "→" + l.target);
      const ax = a.x + cardWidth + 3,
        bx = b.x - 3,
        mid = (ax + bx) / 2;
      const ay = p.source + (l.n * scale) / 2,
        by = p.target + (l.n * scale) / 2;
      highlightLayer
        .append("path")
        .attr("d", `M${ax},${ay}C${mid},${ay} ${mid},${by} ${bx},${by}`)
        .attr("fill", "none")
        .attr("stroke", color)
        .attr("stroke-width", 2.5)
        .attr("stroke-dasharray", dash)
        .attr("data-path-student", path.student);
    }
  }
  for (const step of steps) {
    const observed = Number(
      analysis.coverage?.observedByStep?.[step] ?? d3.sum(byStep.get(step), (n) => n.n),
    );
    svg.append("text").attr("x", x(step)).attr("y", 26).attr("font-weight", 650).text(stepLabel(step));
    svg
      .append("text")
      .attr("x", x(step))
      .attr("y", 49)
      .style("font-size", "13px")
      .style("fill", C.muted)
      .text(count(observed) + " 人 · " + byStep.get(step).length + " 道题");
    if (step > 0 && observed === 0)
      svg.append("text").attr("x", x(step)).attr("y", 116).style("fill", C.muted).text("没有后续观察");
  }
  const nodeLayer = svg.append("g").attr("class", "qv-nodes");
  const cards = nodeLayer
    .selectAll("g.qv-node")
    .data(visible)
    .join("g")
    .attr("class", "qv-node")
    .attr("data-node", (n) => n.id)
    .attr("data-count", (n) => n.n)
    .attr("transform", (n) => `translate(${positions.get(n.id).x},${positions.get(n.id).y})`);
  cards.each(function (n) {
    const card = d3.select(this),
      selected = pathHasNode(primary, n),
      compared = pathHasNode(comparison, n);
    card
      .append("rect")
      .attr("width", cardWidth)
      .attr("height", cardHeight)
      .attr("rx", 8)
      .attr("fill", selected ? "#edf7f0" : compared ? "#f4f0f9" : "white")
      .attr("stroke", selected ? C.green : compared ? C.purple : C.line)
      .attr("stroke-width", selected || compared ? 2 : 1);
    const portHeight = n.n * scale;
    for (const portX of [-3, cardWidth])
      card
        .append("rect")
        .attr("x", portX)
        .attr("y", (cardHeight - portHeight) / 2)
        .attr("width", 3)
        .attr("height", portHeight)
        .attr("fill", selected ? C.green : compared ? C.purple : "#8eb49f");
    card
      .append("text")
      .attr("x", 11)
      .attr("y", 23)
      .attr("font-weight", 650)
      .text("题 " + n.problemId);
    card
      .append("text")
      .attr("x", cardWidth - 10)
      .attr("y", 23)
      .attr("text-anchor", "end")
      .style("font-size", "13px")
      .text(count(n.n) + " 人");
    const metrics = [
      ["首答", n.firstCorrectN, C.green, "首答正确"],
      ["提示", n.hintN, C.purple, "使用提示"],
      ["多次", n.multiAttemptN, C.orange, "多次提交"],
    ];
    for (let i = 0; i < metrics.length; i++) {
      const [label, numerator, color, fullLabel] = metrics[i],
        left = 11 + i * 54,
        barWidth = 44;
      const metric = card.append("g");
      metric
        .append("text")
        .attr("x", left)
        .attr("y", 48)
        .style("font-size", "13px")
        .style("fill", C.muted)
        .text(label);
      metric
        .append("rect")
        .attr("x", left)
        .attr("y", 56)
        .attr("width", barWidth)
        .attr("height", 6)
        .attr("rx", 2)
        .attr("fill", "#e9eee9");
      metric
        .append("rect")
        .attr("x", left)
        .attr("y", 56)
        .attr("width", n.n ? Math.max(0, Math.min(1, numerator / n.n)) * barWidth : 0)
        .attr("height", 6)
        .attr("rx", 2)
        .attr("fill", color)
        .attr("data-metric", fullLabel)
        .attr("data-numerator", numerator)
        .attr("data-denominator", n.n);
      metric
        .append("title")
        .text(fullLabel + "：" + ratio(numerator, n.n) + "；三条指标独立计算，可同时发生。");
    }
    const note =
      n.step === 1
        ? "点击：只看下一题为此题的学生。"
        : "悬浮：查看相关真实连接；在下方学生序列中选择个体。";
    card
      .append("title")
      .text(
        `${stepLabel(n.step)} · 题 ${n.problemId}\n${n.n} 人\n首答正确：${ratio(n.firstCorrectN, n.n)}\n使用提示：${ratio(n.hintN, n.n)}\n多次提交：${ratio(n.multiAttemptN, n.n)}\n${note}`,
      );
    if (n.step === 1)
      activate(card, () => onChange({ target: String(n.problemId), student: 0, compareStudent: 0 }));
    else card.attr("tabindex", 0).attr("role", "group");
  });
  function highlight(id) {
    links.attr("fill-opacity", (l) => (!id ? 0.33 : l.source === id || l.target === id ? 0.76 : 0.06));
  }
  cards
    .on("mouseenter", (_, n) => highlight(n.id))
    .on("mouseleave", () => highlight(null))
    .on("focus", (_, n) => highlight(n.id))
    .on("blur", () => highlight(null));
  const folds = frame.append("div").attr("class", "qv-folds");
  for (const step of steps.slice(1)) {
    const hidden = byStep.get(step).filter((n) => !visibleIds.has(n.id));
    const missing = Number(
      analysis.coverage?.unobservedByStep?.[step] ?? paths.length - d3.sum(byStep.get(step), (n) => n.n),
    );
    const item = folds.append("span").attr("data-coverage-step", step);
    item.append("span").text(stepLabel(step) + "：");
    if (hidden.length)
      item
        .append("b")
        .attr(
          "data-hidden-count",
          d3.sum(hidden, (n) => n.n),
        )
        .text("折叠 " + hidden.length + " 题 / " + count(d3.sum(hidden, (n) => n.n)) + " 人；");
    item.append("span").text("未观察 " + count(missing) + " 人");
  }
  frame
    .append("p")
    .attr("class", "qv-note")
    .text(
      "流带厚度＝人数；卡片高度不表示人数。三条小条各以本题人数为分母，可重叠。实线 / 虚线分别标出选中 / 对比学生的真实路径。",
    );
  frame
    .append("p")
    .attr("class", "qv-note")
    .text(
      "点击下一题卡片筛选；点击流带选择其中一位学生。仅连接两端可见的真实记录，折叠部分保留在统计中。未观察后续不等于失败。",
    );
  const details = frame.append("details").attr("class", "qv-list").attr("data-action", "question-list");
  details.append("summary").text("全部下一题 · " + byStep.get(1).length + " 道（按人数排序）");
  const questionList = details.append("div").attr("class", "qv-list-items");
  for (const n of byStep.get(1))
    questionList
      .append("button")
      .attr("type", "button")
      .attr("data-target-question", n.problemId)
      .attr("class", String(state.target) === String(n.problemId) ? "qv-selected" : null)
      .text("题 " + n.problemId + " · " + count(n.n) + " 人")
      .attr("title", "下一题首答正确：" + ratio(n.firstCorrectN, n.n))
      .on("click", () => onChange({ target: String(n.problemId), student: 0, compareStudent: 0 }));
}

export function drawSequenceRows(container, { analysis, state = {}, onChange = () => {} }) {
  const { node, frame } = rootFor(container, "sequence-rows");
  const paths = [...(analysis?.paths || [])].sort(
    (a, b) => String(a.pattern).localeCompare(String(b.pattern)) || a.student - b.student,
  );
  if (!paths.length) {
    frame.append("div").attr("class", "qv-empty").text("当前筛选没有可显示的学生记录。");
    return;
  }
  const selectedId = Number(state.student),
    comparisonId = Number(state.compareStudent);
  const signature = paths.map((p) => p.student).join(",");
  let paging = sequencePages.get(node);
  if (!paging || paging.signature !== signature) {
    paging = { signature, limit: 24 };
    sequencePages.set(node, paging);
  }
  const toolbar = frame.append("div").attr("class", "qv-toolbar");
  toolbar.append("strong").text(count(paths.length) + " 位学生 · 后续三题记录");
  const buttons = toolbar.append("div").style("display", "flex").style("gap", "8px");
  if (comparisonId)
    buttons
      .append("button")
      .attr("type", "button")
      .text("取消对比")
      .on("click", () => onChange({ compareStudent: 0 }));
  if (selectedId)
    buttons
      .append("button")
      .attr("type", "button")
      .text("清除学生选择")
      .on("click", () => onChange({ student: 0, compareStudent: 0 }));
  frame
    .append("p")
    .attr("class", "qv-note")
    .text(
      "按后续表现模式排列。点击“选择”高亮一位学生；再点另一行的“对比”同时追踪两人。题号和顺序均来自实际记录。",
    );

  const selectedPaths = paths
    .filter((p) => p.student === selectedId || p.student === comparisonId)
    .sort((a, b) => (a.student === selectedId ? -1 : 1) - (b.student === selectedId ? -1 : 1));
  if (selectedPaths.length) {
    const selectedBox = frame
      .append("div")
      .style("margin-bottom", "14px")
      .attr("data-sequence-comparison", "true");
    selectedBox.append("p").attr("class", "qv-note").text("当前选择（固定显示，不受下方分页影响）");
    renderRows(selectedBox, selectedPaths, "selection");
  }
  const listBox = frame.append("div");
  const pager = frame.append("div").attr("class", "qv-paging");
  function renderRows(parent, rows, kind) {
    const scroll = parent.append("div").attr("class", "qv-scroll");
    const table = scroll
      .append("table")
      .style("min-width", "875px")
      .attr("aria-label", kind === "selection" ? "已选学生的题目序列" : "当前队列的学生题目序列");
    const colgroup = table.append("colgroup");
    colgroup.append("col").style("width", "195px");
    for (let i = 0; i < 4; i++) colgroup.append("col");
    const head = table.append("thead").append("tr");
    head.append("th").attr("scope", "col").text("学生 / 班级");
    for (let i = 0; i < 4; i++) head.append("th").attr("scope", "col").text(stepLabel(i));
    const body = table.append("tbody");
    const row = body
      .selectAll("tr")
      .data(rows)
      .join("tr")
      .attr("data-student", (p) => p.student)
      .attr("data-pattern", (p) => p.pattern)
      .attr("class", (p) =>
        p.student === selectedId ? "qv-primary-row" : p.student === comparisonId ? "qv-compare-row" : null,
      );
    row.each(function (path) {
      const tr = d3.select(this),
        studentCell = tr.append("td");
      studentCell.append("strong").text("学生 " + path.student);
      studentCell
        .append("div")
        .attr("class", "qv-row-meta")
        .text("班级 " + path.anchorClassId);
      const actions = studentCell.append("div").attr("class", "qv-student-buttons");
      actions
        .append("button")
        .attr("type", "button")
        .attr("data-select-student", path.student)
        .attr("class", path.student === selectedId ? "qv-selected" : null)
        .attr("aria-pressed", path.student === selectedId)
        .text(path.student === selectedId ? "已选择" : "选择")
        .on("click", () =>
          onChange({
            student: path.student,
            compareStudent: path.student === comparisonId ? 0 : comparisonId,
          }),
        );
      actions
        .append("button")
        .attr("type", "button")
        .attr("data-compare-student", path.student)
        .attr("disabled", !selectedId || path.student === selectedId ? true : null)
        .attr("class", path.student === comparisonId ? "qv-compare" : null)
        .attr("aria-pressed", path.student === comparisonId)
        .text(path.student === comparisonId ? "对比中" : "对比")
        .attr("title", selectedId ? "与学生 " + selectedId + " 对比" : "请先选择一位学生")
        .on("click", () => onChange({ compareStudent: path.student === comparisonId ? 0 : path.student }));
      for (let step = 0; step < 4; step++) {
        const cell = tr.append("td"),
          event = path.events[step];
        if (!event) {
          cell.append("div").attr("class", "qv-event").style("color", C.muted).text("未观察后续");
          continue;
        }
        const detail = cell
          .append("div")
          .attr("class", "qv-event")
          .attr("data-event", orderOf(event))
          .attr("title", eventTitle(event, path, step));
        detail.append("strong").text("题 " + problemOf(event));
        const result = detail.append("div").attr("class", "qv-result");
        result.append("i").attr("class", "qv-dot").style("background", resultColor(event));
        result.append("span").text(resultLabel(event));
        detail
          .append("span")
          .attr("class", "qv-badges")
          .text("提示 " + event.hints + " · 提交 " + event.attempts);
      }
    });
  }
  function renderPage() {
    listBox.selectAll("*").remove();
    pager.selectAll("*").remove();
    const shown = paths.slice(0, paging.limit);
    renderRows(listBox, shown, "all");
    pager
      .append("span")
      .attr("data-visible-students", shown.length)
      .text(
        "显示 " + count(shown.length) + " / " + count(paths.length) + " 人；上方统计始终包含完整筛选队列。",
      );
    if (paging.limit < paths.length) {
      pager
        .append("button")
        .attr("type", "button")
        .attr("data-action", "more-students")
        .text("再显示 24 人")
        .on("click", () => {
          paging.limit += 24;
          renderPage();
        });
      pager
        .append("button")
        .attr("type", "button")
        .attr("data-action", "all-students")
        .text("显示全部")
        .on("click", () => {
          paging.limit = paths.length;
          renderPage();
        });
    }
    if (paging.limit > 24)
      pager
        .append("button")
        .attr("type", "button")
        .text("收起为 24 人")
        .on("click", () => {
          paging.limit = 24;
          renderPage();
        });
  }
  renderPage();
}
