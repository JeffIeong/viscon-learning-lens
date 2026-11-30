import { actionGroup, groups } from "./model.js";

const actionColors = {
  incorrectThenHint: "#c48747",
  hintFirst: "#8974ab",
  stepsFirst: "#668fa3",
  multipleAttemptsNoHint: "#cc7051",
  otherFirstIncorrect: "#a29b85",
  firstCorrect: "#3c866c",
};
const outcomes = {
  success: ["后续首答正确", "#438672"],
  difficulty: ["后续仍未成功", "#c47b54"],
  missing: ["无可配对记录", "#9aa8a3"],
};
export const outcomeOf = (row) => (!row.next ? "missing" : row.next.correct ? "success" : "difficulty");

function selectFrom(node, detail) {
  node.dispatchEvent(new CustomEvent("lens-select", { bubbles: true, detail }));
}
function activate(mark, handler) {
  mark
    .attr("role", "button")
    .attr("tabindex", 0)
    .on("click", handler)
    .on("keydown", function (event, d) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handler.call(this, event, d);
      }
    });
}

// Two aligned columns share one pixels-per-student scale. Every learner contributes exactly one ribbon.
export function drawFlow(node, evidence, state) {
  const box = d3.select(node);
  box.selectAll("*").remove();
  if (!evidence.length) return;
  const width = 820,
    left = 185,
    right = 600,
    scale = 155 / evidence.length,
    gap = 17;
  const svg = box
    .append("svg")
    .attr("class", "flow-svg")
    .attr("viewBox", "0 0 820 300")
    .attr("aria-label", "起点行为到下一题首答结果的人数流图");
  const byGroup = d3.group(evidence, (r) => r.group),
    byResult = d3.group(evidence, outcomeOf);
  function column(ids, map) {
    const nodes = new Map();
    let y = 20;
    for (const id of ids) {
      const rows = map.get(id);
      if (!rows) continue;
      const h = rows.length * scale;
      nodes.set(id, { id, y, h, cursor: y, rows });
      y += h + gap;
    }
    return nodes;
  }
  const sources = column(Object.keys(groups), byGroup),
    sinks = column(Object.keys(outcomes), byResult);
  const links = svg.append("g"),
    ribbon = d3
      .area()
      .x((d) => d.x)
      .y0((d) => d.y)
      .y1((d) => d.y + d.h)
      .curve(d3.curveBumpX);
  for (const a of sources.values()) {
    const results = d3.group(a.rows, outcomeOf);
    for (const b of sinks.values()) {
      const n = results.get(b.id)?.length;
      if (!n) continue;
      const h = n * scale,
        text = groups[a.id] + " → " + outcomes[b.id][0] + "：" + n + " / " + a.rows.length + " 人";
      const selected = a.id === state.group && (state.outcome === "all" || b.id === state.outcome);
      const path = links
        .append("path")
        .attr(
          "d",
          ribbon([
            { x: left + 10, y: a.cursor, h },
            { x: right, y: b.cursor, h },
          ]),
        )
        .attr("fill", outcomes[b.id][1])
        .attr("fill-opacity", selected ? 0.81 : 0.25)
        .attr("stroke", results.get(b.id).some((r) => r.a.student === state.student) ? "#244e40" : "none")
        .attr("data-flow", a.id + "-" + b.id)
        .attr("data-count", n)
        .attr("aria-label", text);
      activate(path, () => selectFrom(node, { group: a.id, outcome: b.id, target: "all", student: 0 }));
      path.append("title").text(text);
      a.cursor += h;
      b.cursor += h;
    }
  }
  for (const [nodes, x, leftSide] of [
    [sources, left, true],
    [sinks, right, false],
  ]) {
    for (const n of nodes.values()) {
      const color = leftSide ? actionColors[n.id] : outcomes[n.id][1];
      svg
        .append("rect")
        .attr("x", x)
        .attr("y", n.y)
        .attr("width", 10)
        .attr("height", n.h)
        .attr("fill", color);
      const label = (leftSide ? groups[n.id] : outcomes[n.id][0]) + " · " + n.rows.length;
      svg
        .append("text")
        .attr("x", leftSide ? x - 8 : x + 18)
        .attr("y", n.y + n.h / 2 + 4)
        .attr("text-anchor", leftSide ? "end" : "start")
        .text(label);
    }
  }
  const bottom = Math.max(...[...sources.values(), ...sinks.values()].map((n) => n.y + n.h)) + 20;
  svg.attr("viewBox", "0 0 " + width + " " + Math.ceil(bottom));
}

// Align every peer column to the actual problem on the selected learner's path.
// Peer counts use each other student's earliest observed record for that question in the chosen scope.
export function drawPeerPath(node, index, selected, state) {
  const box = d3.select(node);
  box.selectAll("*").remove();
  if (!selected || !state.traceSkill) {
    box.append("p").attr("class", "footnote").text("选择带有知识点标签的学生记录后，可查看同伴对照。");
    return;
  }
  const anchor = selected.a;
  const history = index.histories
    .get(anchor.classId + "/" + anchor.student)
    .filter((e) => e.tags.includes(state.traceSkill));
  const center = history.findIndex((e) => e.order === anchor.order);
  const events = history.slice(Math.max(0, center - 3), center + 4);
  const peers = new Map(events.map((e) => [e.problem, new Map()]));
  const classes = new Set(state.peerScope === "selected" ? state.classes : [anchor.classId]);
  for (const e of index.events) {
    const pool = peers.get(e.problem);
    if (
      pool &&
      classes.has(e.classId) &&
      e.student !== anchor.student &&
      !pool.has(e.student) &&
      e.tags.includes(state.traceSkill)
    )
      pool.set(e.student, e);
  }
  const active = events.find((e) => e.order === state.peerOrder) || anchor;
  const legend = box.append("div").attr("class", "behavior-key");
  for (const [id, label] of Object.entries(groups)) {
    const item = legend.append("span");
    item.append("i").style("background", actionColors[id]);
    item.append("span").text(label);
  }
  const w = Math.max(475, 110 + events.length * 93),
    start = 105;
  const svg = box
    .append("div")
    .attr("class", "path-scroll")
    .append("svg")
    .attr("class", "zipper-svg")
    .attr("viewBox", "0 0 " + w + " 151")
    .attr("aria-label", "每题的同伴行为分布与所选学生个人表现对照");
  svg
    .append("path")
    .attr("d", "M" + (start - 5) + " 80H" + (w - 12))
    .attr("stroke", "#a6b9ae");
  for (const [y, label] of [
    [44, "同伴"],
    [102, "学生 " + anchor.student],
  ])
    svg.append("text").attr("x", 4).attr("y", y).text(label);
  const step = (w - start - 10) / events.length;
  for (const [i, e] of events.entries()) {
    const pool = peers.get(e.problem),
      counts = d3.rollup(pool.values(), (xs) => xs.length, actionGroup);
    const x = start + i * step,
      cell = svg
        .append("g")
        .attr("transform", "translate(" + x + ",0)")
        .attr("data-peer-order", e.order)
        .attr(
          "aria-label",
          "题 " + e.problem + "，" + groups[actionGroup(e)] + "，同伴 " + pool.size + " 人",
        );
    activate(cell, () => selectFrom(node, { peerOrder: e.order }));
    const bw = step - 9,
      pad = 3;
    cell
      .append("rect")
      .attr("x", -2)
      .attr("y", 3)
      .attr("width", bw + 4)
      .attr("height", 143)
      .attr("rx", 6)
      .attr("fill", active.order === e.order ? "#edf4ed" : "transparent")
      .attr("stroke", active.order === e.order ? "#77a48b" : "transparent");
    cell
      .append("text")
      .attr("x", bw / 2)
      .attr("y", 18)
      .attr("text-anchor", "middle")
      .text(
        e.order === anchor.order
          ? "起点题"
          : e.order < anchor.order
            ? "起点前 " + (events.indexOf(anchor) - i)
            : "起点后 " + (i - events.indexOf(anchor)),
      );
    let offset = 0;
    if (i < state.openTeeth) {
      for (const id of Object.keys(groups)) {
        const h = ((counts.get(id) || 0) / Math.max(1, pool.size)) * 35;
        if (h)
          cell
            .append("rect")
            .attr("x", pad)
            .attr("width", bw - 2 * pad)
            .attr("y", 64 - offset - h)
            .attr("height", h)
            .attr("fill", actionColors[id]);
        offset += h;
      }
    } else if (pool.size) {
      const sorted = [...counts].sort((a, b) => b[1] - a[1]);
      const tied = sorted.filter((x) => x[1] === sorted[0][1]);
      tied.forEach(([id], j) =>
        cell
          .append("rect")
          .attr("x", pad + (j * (bw - 2 * pad)) / tied.length)
          .attr("y", 29)
          .attr("width", (bw - 2 * pad) / tied.length)
          .attr("height", 35)
          .attr("fill", actionColors[id]),
      );
    }
    if (!pool.size)
      cell
        .append("text")
        .attr("x", bw / 2)
        .attr("y", 53)
        .attr("text-anchor", "middle")
        .text("无同伴");
    cell
      .append("text")
      .attr("x", bw / 2)
      .attr("y", 77)
      .attr("text-anchor", "middle")
      .text(pool.size + " 人");
    cell
      .append("rect")
      .attr("x", pad)
      .attr("y", 86)
      .attr("width", bw - 2 * pad)
      .attr("height", 19)
      .attr("rx", 3)
      .attr("fill", actionColors[actionGroup(e)]);
    cell
      .append("text")
      .attr("x", bw / 2)
      .attr("y", 128)
      .attr("text-anchor", "middle")
      .text("#" + e.problem);
    cell.append("title").text("记录 " + e.order + " · " + e.hints + " 次提示 · " + e.attempts + " 次提交");
  }
  const peerRows = [...peers.get(active.problem).values()];
  const counts = d3.rollup(peerRows, (rows) => rows.length, actionGroup);
  box
    .append("p")
    .attr("class", "peer-detail")
    .text(
      "题 " +
        active.problem +
        " · 学生 " +
        anchor.student +
        "：" +
        groups[actionGroup(active)] +
        "，" +
        active.hints +
        " 次提示、" +
        active.attempts +
        " 次提交（order_id " +
        active.order +
        "）。",
    );
  box
    .append("p")
    .attr("class", "footnote")
    .text(
      "同题同伴 " +
        peerRows.length +
        " 人" +
        (peerRows.length
          ? " · " +
            Object.entries(groups)
              .filter(([id]) => counts.has(id))
              .map(([id, label]) => label + " " + counts.get(id) + " 人")
              .join("，")
          : ""),
    );
}
