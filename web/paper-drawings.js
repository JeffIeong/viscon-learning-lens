import { actionGroup } from "./model.js";

const behavior = {
  firstCorrect: ["首答正确", "#55986e"],
  multipleAttemptsNoHint: ["多次提交、无提示", "#e7b94e"],
  incorrectThenHint: ["先答错后求提示", "#d88247"],
  hintFirst: ["先求提示", "#9b7caf"],
  stepsFirst: ["先求分步", "#678da5"],
  otherFirstIncorrect: ["其他未成功", "#b76156"],
};
const indicators = [
  ["首答正确", (e) => e.correct === 1],
  ["请求提示", (e) => e.hints > 0],
  ["多次提交", (e) => e.attempts > 1],
  ["先求帮助", (e) => e.action !== 0],
];
const stages = ["首答正确", "先答未成功", "先求帮助", "无后续记录"];
const ink = "#273735",
  muted = "#566966",
  line = "#dbe3df";
const category = (e) => (!e ? 3 : e.correct ? 0 : e.action === 0 ? 1 : 2);

function text(g, x, y, value, size = 13, fill = ink, anchor = "start", weight = 400) {
  return g
    .append("text")
    .attr("x", x)
    .attr("y", y)
    .attr("font-size", size)
    .attr("fill", fill)
    .attr("text-anchor", anchor)
    .attr("font-weight", weight)
    .text(value);
}
function rect(g, x, y, w, h, fill, stroke = "none", r = 0) {
  return g
    .append("rect")
    .attr("x", x)
    .attr("y", y)
    .attr("width", w)
    .attr("height", h)
    .attr("fill", fill)
    .attr("stroke", stroke)
    .attr("rx", r);
}
function path(g, d, color, width = 1) {
  return g
    .append("path")
    .attr("d", d)
    .attr("fill", "none")
    .attr("stroke", color)
    .attr("stroke-width", width)
    .attr("stroke-linecap", "round");
}
function button(g, label, fn) {
  g.attr("role", "button")
    .attr("tabindex", 0)
    .attr("aria-label", label)
    .on("click", fn)
    .on("keydown", (event) => {
      if (["Enter", " "].includes(event.key)) {
        event.preventDefault();
        fn();
      }
    });
  g.append("title").text(label);
}
function figure(parent, title, subtitle, height) {
  const root = d3.select(parent);
  root.selectAll("*").remove();
  const svg = root
    .append("svg")
    .attr("xmlns", "http://www.w3.org/2000/svg")
    .attr("width", 1180)
    .attr("height", height)
    .attr("viewBox", "0 0 1180 " + height)
    .attr("role", "group")
    .attr("aria-label", title)
    .attr("font-family", "Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif");
  rect(svg, 0, 0, 1180, height, "white");
  text(svg, 26, 36, title, 23, ink, "start", 700);
  text(svg, 27, 61, subtitle, 13, muted);
  path(svg, "M26 77H1154", line);
  return svg;
}
function panel(g, x, y, title) {
  text(g, x, y, title, 15, ink, "start", 650);
}
function percent(n, d) {
  return d ? Math.round((n / d) * 100) + "%" : "—";
}

export function pathsFromAnchor(index, evidence, skill) {
  return evidence.map(({ a, next }) => {
    const history = index.histories.get(a.classId + "/" + a.student).filter((e) => e.tags.includes(skill));
    const pos = history.findIndex((e) => e.order === a.order),
      events = [a];
    for (let i = pos + 1; i < history.length && events.length < 4; i++) {
      if (history[i].problem !== events[events.length - 1].problem) events.push(history[i]);
    }
    if ((events[1]?.order ?? null) !== (next?.order ?? null)) throw Error("后续题配对不一致。");
    return { student: a.student, events, past: history.slice(Math.max(0, pos - 5), pos + 1) };
  });
}

export function drawPeerFigure(
  parent,
  { index, paths, current, classes, skill, problem, open, activeOrder, activeBranch, select },
) {
  const svg = figure(
    parent,
    "PeerLens 式同伴学习路径",
    "起点题 " +
      problem +
      "  ·  知识点 " +
      skill +
      "  ·  学生 " +
      current.student +
      "  ·  所选 " +
      classes.length +
      " 个班",
    500,
  );
  const past = current.past,
    pools = new Map(past.map((e) => [e.problem, new Map()]));
  const classSet = new Set(classes);
  for (const e of index.events) {
    const pool = pools.get(e.problem);
    if (
      pool &&
      classSet.has(e.classId) &&
      e.student !== current.student &&
      !pool.has(e.student) &&
      e.tags.includes(skill)
    )
      pool.set(e.student, e);
  }
  const anchor = current.events[0],
    focus = past.find((e) => e.order === activeOrder) || anchor;
  const pool = [...pools.get(focus.problem).values()];
  const peers = paths.filter((p) => p.student !== current.student);
  const observed = peers.filter((p) => p.events[1]);
  const branches = [...d3.group(observed, (p) => p.events[1].problem)]
    .sort((a, b) => b[1].length - a[1].length || a[0] - b[0])
    .slice(0, 3);
  const branch = branches.find(([id]) => id === activeBranch);
  panel(svg, 27, 109, "同题同伴");
  panel(svg, 268, 109, "已观测的个人历史");
  panel(svg, 681, 109, "同伴接下来做了哪题");
  panel(svg, 953, 109, branch ? "后续题档案" : "历史题档案");
  for (const x of [245, 931]) path(svg, "M" + x + " 94V398", line);
  text(svg, 28, 136, "所选题 #" + focus.problem + " · " + pool.length + " 名其他学生", 12);
  // A four-axis profile compares the individual observation with fractions of the peer cohort.
  const cx = 127,
    cy = 241,
    r = 55,
    vertex = (i, v) => [cx + Math.sin((i * Math.PI) / 2) * r * v, cy - Math.cos((i * Math.PI) / 2) * r * v];
  const polygon = d3.line().curve(d3.curveLinearClosed);
  for (const v of [0.5, 1]) path(svg, polygon(indicators.map((_, i) => vertex(i, v))), line);
  indicators.forEach(([name], i) => {
    path(svg, "M" + cx + " " + cy + "L" + vertex(i, 1).join(" "), line);
    const [x, y] = vertex(i, 1.19);
    text(svg, x, y + (i === 2 ? 8 : 3), name, 12, muted, i === 1 ? "start" : i === 3 ? "end" : "middle");
  });
  if (pool.length)
    svg
      .append("path")
      .attr(
        "d",
        polygon(
          indicators.map(([, fn], i) =>
            vertex(
              i,
              d3.mean(pool, (e) => +fn(e)),
            ),
          ),
        ),
      )
      .attr("fill", "#7297ba")
      .attr("fill-opacity", 0.25)
      .attr("stroke", "#547fa6")
      .attr("stroke-width", 2);
  const personal = indicators.map(([, fn], i) => vertex(i, +fn(focus)));
  path(svg, polygon(personal), "#b26e38", 2);
  personal.forEach(([x, y]) =>
    svg.append("circle").attr("cx", x).attr("cy", y).attr("r", 3).attr("fill", "#b26e38"),
  );
  text(svg, 30, 349, "● 个人（0 或 1）", 13, "#a06132");
  text(svg, 30, 372, "● 同伴中出现该行为的比例", 13, "#537c9d");
  const left = 286,
    end = 623,
    sp = (end - left) / Math.max(1, past.length - 1);
  const axisX = (i) => (past.length === 1 ? end : left + i * sp);
  const rail = "#c8ad82";
  path(svg, "M271 207H646", rail, 5);
  path(svg, "M271 273H646", rail, 5);
  text(svg, 268, 164, "上排：同伴首次遇到同题时的行为", 12, muted);
  text(svg, 268, 340, "下排：学生 " + current.student + " 的实际行为", 12, muted);
  past.forEach((e, i) => {
    const x = axisX(i),
      w = 22,
      records = [...pools.get(e.problem).values()];
    const counts = d3.rollup(records, (v) => v.length, actionGroup);
    const g = svg.append("g").attr("data-order", e.order);
    rect(
      g,
      x - w / 2 - 6,
      182,
      w + 12,
      110,
      e.order === focus.order ? "#fcf3d9" : "transparent",
      "none",
      4,
    );
    let y = 209;
    if (i < open) {
      for (const [id, [, color]] of Object.entries(behavior)) {
        const h = (35 * (counts.get(id) || 0)) / (records.length || 1);
        if (h > 0) {
          rect(g, x - w / 2, y, w, h, color);
          y += h;
        }
      }
    } else if (counts.size) {
      const max = d3.max(counts.values()),
        tied = [...counts].filter(([, n]) => n === max);
      tied.forEach(([id], k) =>
        rect(g, x - w / 2 + (k * w) / tied.length, y, w / tied.length, 12, behavior[id][1]),
      );
    }
    rect(g, x - w / 2, 255, w, 16, behavior[actionGroup(e)][1]);
    text(
      g,
      x,
      195,
      e.order === anchor.order ? "起点" : String(records.length) + " 人",
      11,
      muted,
      "middle",
    );
    text(g, x, 303, String(e.problem), 12, ink, "middle", e.order === focus.order ? 700 : 400);
    button(
      g,
      "题 " + e.problem + " · " + behavior[actionGroup(e)][0] + " · 同伴 " + records.length + " 人",
      () => select(e.order, null),
    );
  });
  const splitX = 650;
  branches.forEach(([id, rows], i) => {
    const y = 155 + i * 80;
    path(svg, "M" + splitX + " 240C710 240 692 " + y + " 744 " + y + "H904", rail, 4);
    const g = svg.append("g").attr("data-branch", id);
    rect(g, 746, y - 23, 160, 47, "white", branch?.[0] === id ? "#476e8f" : "#d9dece", 5);
    const n = d3.sum(rows, (p) => p.events[1].correct);
    text(g, 755, y - 3, "#" + id + "  ·  " + rows.length + " 人", 14, ink, "start", 650);
    rect(g, 755, y + 7, 82, 7, "#efd4bd");
    rect(g, 755, y + 7, (82 * n) / rows.length, 7, behavior.firstCorrect[1]);
    text(g, 895, y + 15, n + "/" + rows.length, 11, muted, "end");
    button(g, "后续题 " + id + " · " + n + "/" + rows.length + " 人首答正确", () =>
      select(focus.order, id),
    );
  });
  if (!branches.length) text(svg, 723, 238, "暂无同伴后续题", 13, muted);
  text(svg, 680, 367, "按人数取前三，绿段表示首答正确。", 12, muted);
  text(svg, 680, 387, "有后续 " + observed.length + " 人 / 同伴 " + peers.length + " 人", 12, muted);
  if (branch) {
    text(svg, 954, 150, "题 " + branch[0], 21, ink, "start", 700);
    text(svg, 954, 181, "从起点到该题：" + branch[1].length + " 人");
    text(svg, 954, 208, "首答正确：" + d3.sum(branch[1], (p) => p.events[1].correct) + " 人");
    text(svg, 954, 243, "记录示例", 12, muted);
    branch[1]
      .slice(0, 3)
      .forEach((p, i) =>
        text(svg, 954, 269 + i * 27, "学生 " + p.student + " · #" + p.events[1].order, 11),
      );
  } else {
    text(svg, 954, 150, "题 " + focus.problem, 21, ink, "start", 700);
    text(svg, 954, 182, behavior[actionGroup(focus)][0], 15, behavior[actionGroup(focus)][1]);
    text(svg, 954, 214, focus.hints + " 次提示  /  " + focus.attempts + " 次提交");
    text(svg, 954, 244, "order_id  " + focus.order, 12, muted);
    text(svg, 954, 290, "同题同伴首答正确", 13, muted);
    text(
      svg,
      954,
      318,
      d3.sum(pool, (e) => e.correct) + " / " + pool.length + " 人",
      21,
      ink,
      "start",
      650,
    );
  }
  path(svg, "M26 410H1154", line);
  let lx = 28;
  for (const [, [name, color]] of Object.entries(behavior)) {
    rect(svg, lx, 428, 12, 12, color);
    text(svg, lx + 18, 439, name, 12);
    lx += 28 + name.length * 13;
  }
  text(
    svg,
    27,
    474,
    "数据：ASSISTments 2009–2010  ·  齿形按练习先后排列；右侧为已观测后续题频数。图形设计参考 Xia 等，CHI 2019，Fig. 4。",
    12,
    muted,
  );
}

export function drawTransitionFigure(parent, { paths, current, problem, skill, activeNode, select }) {
  const len = paths.length,
    columns = d3.range(4).map((i) => d3.group(paths, (p) => category(p.events[i])));
  const stageX = [235, 432, 629, 826],
    stageY = [162, 226, 290, 354];
  const stepName = (i) => (i ? "后续第 " + i + " 题" : "起点题");
  const svg = figure(
    parent,
    "QLens 式多步学习行为转移",
    "起点题 " +
      problem +
      "  ·  知识点 " +
      skill +
      "  ·  " +
      len +
      " 名学生  ·  高亮学生 " +
      current.student,
    565,
  );
  panel(svg, 28, 108, "练习状态");
  panel(svg, 953, 108, "选中节点");
  path(svg, "M923 94V500", line);
  stageY.forEach((y, k) => {
    text(svg, 29, y + 5, stages[k], 14, k === 3 ? muted : ink);
    path(svg, "M133 " + y + "H895", "#e4e8e8").attr("stroke-dasharray", "3 5");
  });
  const glyphW = (n) => 14 + (43 * n) / len;
  function curve(step, a, b) {
    const x1 = stageX[step] + glyphW(columns[step].get(a).length) / 2,
      x2 = stageX[step + 1] - glyphW(columns[step + 1].get(b).length) / 2;
    return d3.linkHorizontal()({ source: [x1, stageY[a]], target: [x2, stageY[b]] });
  }
  for (let i = 0; i < 3; i++) {
    const movement = d3.rollup(
      paths,
      (v) => v.length,
      (p) => category(p.events[i]),
      (p) => category(p.events[i + 1]),
    );
    for (const [a, targets] of movement)
      for (const [b, n] of targets) {
        const mark = path(svg, curve(i, a, b), "#97a6b1", (n / len) * 38)
          .attr("stroke-opacity", 0.56)
          .attr("data-segment", i)
          .attr("data-count", n);
        mark
          .append("title")
          .text(
            stepName(i) + " " + stages[a] + " → " + stepName(i + 1) + " " + stages[b] + " · " + n + " 人",
          );
      }
    const a = category(current.events[i]),
      b = category(current.events[i + 1]);
    if (current.events[i + 1]) path(svg, curve(i, a, b), "#c5493a", 2.5);
  }
  const [step, kind] =
    activeNode && columns[activeNode[0]]?.has(activeNode[1])
      ? activeNode
      : [0, category(current.events[0])];
  for (const [i, nodes] of columns.entries()) {
    text(svg, stageX[i], 116, stepName(i), 14, ink, "middle", 650);
    for (const [k, members] of nodes) {
      const x = stageX[i],
        y = stageY[k],
        w = glyphW(members.length),
        g = svg.append("g").attr("data-state", i + "-" + k);
      rect(g, x - w / 2 - 4, y - 17, w + 8, 34, "white", i === step && k === kind ? "#b74a3d" : line, 3);
      for (let j = 0; j < 3; j++) {
        const rate = k === 3 ? 0 : d3.mean(members, (p) => +indicators[j][1](p.events[i]));
        rect(
          g,
          x - w / 2,
          y - 11 + j * 8,
          w,
          7,
          k === 3 ? "#d9dddf" : d3.interpolateBlues(0.12 + 0.78 * rate),
          "#bac9d1",
        );
      }
      text(g, x, y - 21, members.length + " 人", 11, muted, "middle");
      button(g, stepName(i) + " · " + stages[k] + " · " + members.length + " 人", () => select(i, k));
    }
  }
  text(svg, 29, 405, "实测投入", 15, ink, "start", 650);
  const observations = columns.map((_, i) => paths.map((p) => p.events[i]).filter(Boolean));
  const series = [
    ["平均提交次数", "#397fa1", "attempts"],
    ["平均提示次数", "#c58448", "hints"],
  ];
  const max =
    d3.max(observations, (obs) => d3.max(series, ([, , key]) => d3.mean(obs, (e) => e[key]))) || 1;
  const scale = d3.scaleLinear().domain([0, max]).range([475, 416]);
  for (const [i, [label, color, key]] of series.entries()) {
    text(svg, 29, 434 + i * 26, label, 13, color);
    const points = observations.map((arr, s) => [stageX[s], d3.mean(arr, (e) => e[key])]);
    const trend = d3
      .line()
      .defined((p) => p[1] != null)
      .x((p) => p[0])
      .y((p) => scale(p[1]));
    path(svg, trend(points), color, 2);
    points
      .filter((p) => p[1] != null)
      .forEach(([x, val]) => {
        svg.append("circle").attr("cx", x).attr("cy", scale(val)).attr("r", 3).attr("fill", color);
        text(svg, x, scale(val) + (i ? 15 : -8), val.toFixed(2), 11, color, "middle");
      });
  }
  text(svg, 29, 500, "有记录人数", 12, muted);
  observations.forEach((obs, i) =>
    text(svg, stageX[i], 500, obs.length + " / " + len, 12, muted, "middle"),
  );
  const selected = columns[step].get(kind),
    events = selected.map((p) => p.events[step]).filter(Boolean);
  text(svg, 954, 143, stepName(step) + " · " + stages[kind], 15, ink, "start", 650);
  text(svg, 954, 174, selected.length + " / " + len + " 人", 21);
  text(svg, 954, 209, "节点自上而下三格", 13, muted);
  indicators.slice(0, 3).forEach(([label, fn], i) => {
    const n = events.filter(fn).length,
      y = 237 + 26 * i;
    text(svg, 954, y, label, 12);
    text(svg, 1139, y, events.length ? percent(n, events.length) : "无记录", 13, ink, "end");
  });
  path(svg, "M953 311H1143", line);
  text(svg, 954, 340, "学生 " + current.student + " 的轨迹", 14, "#a74035", "start", 650);
  current.events.forEach((e, i) =>
    text(svg, 954, 367 + i * 25, stepName(i) + "  #" + e.problem + "  " + stages[category(e)], 11),
  );
  path(svg, "M26 516H1154", line);
  text(
    svg,
    27,
    545,
    "带宽表示人数；蓝色三格依次表示首答正确、请求提示和多次提交的比例。相邻列为同班同技能的下一道异题。参考 Xia 等，TVCG 2021，Figs. 5–7。",
    12,
    muted,
  );
}
