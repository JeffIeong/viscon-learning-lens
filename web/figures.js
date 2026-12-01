import { indexData } from "./model.js";
import { buildAnalysis } from "./analysis.js";
import { decodeSelection, encodeSelection } from "./story-state.js";
import { drawPeerFigure, drawTransitionFigure } from "./paper-drawings.js";

const el = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
let index,
  peerIndex,
  paths,
  classes,
  problem,
  skill,
  selection,
  scope,
  activeOrder,
  activeBranch,
  activeNode;
function updateReturnLink() {
  document.querySelector("header a").href = "explorer.html?" + encodeSelection(selection, scope, index.version);
}
function draw() {
  const current = paths.find((p) => p.student === Number(el("student").value));
  if (!current) return;
  drawPeerFigure(el("peer"), {
    index: peerIndex,
    paths,
    current,
    classes,
    skill,
    problem,
    open: Number(el("unzip").value),
    activeOrder,
    activeBranch,
    select: (order, branch) => {
      activeOrder = order;
      activeBranch = branch;
      draw();
    },
  });
  drawTransitionFigure(el("qlens"), {
    paths,
    current,
    problem,
    skill,
    activeNode,
    select: (step, category) => {
      activeNode = [step, category];
      draw();
    },
  });
}
async function start() {
  scope = query.get("scope") ?? "demo";
  if (!["demo", "full"].includes(scope)) throw Error("链接的数据范围不合法。");
  const response = await fetch("data/" + scope + ".json");
  if (!response.ok) throw Error("无法读取当前数据文件。请回到跨班探索选择案例，或先生成全量数据。");
  const data = await response.json();
  if (data.scope !== scope) throw Error("数据文件与所选范围不一致。");
  index = indexData(data);
  const decoded = decodeSelection(query, index);
  selection = decoded.state;
  classes = selection.classes;
  problem = selection.problem;
  skill = selection.traceSkill;
  if (!skill) throw Error("当前题缺少追踪知识点。请回到跨班探索选择带有知识点的题目。");
  const analysis = buildAnalysis(index, selection);
  paths = analysis.paths.map((path) => {
    const anchor = path.events[0];
    const history = index.histories
      .get(anchor.classId + "/" + path.student)
      .filter((e) => e.tags.includes(skill));
    const pos = history.findIndex((e) => e.order === anchor.order);
    return { ...path, past: history.slice(Math.max(0, pos - 5), pos + 1) };
  });
  updateReturnLink();
  if (!paths.length) throw Error("当前全部筛选条件下为 0 人，未自动放宽条件。请返回跨班探索调整范围。");
  // The historical peer glyphs and future branches use this same selected cohort.
  const pairs = new Set(paths.map((p) => p.events[0].classId + "/" + p.student));
  peerIndex = { ...index, events: index.events.filter((e) => pairs.has(e.classId + "/" + e.student)) };
  const id = selection.student || (decoded.legacy ? 81896 : 0);
  d3.select("#student")
    .selectAll("option")
    .data(paths)
    .join("option")
    .attr("value", (p) => p.student)
    .text((p) => p.student + " · 班 " + p.events[0].classId);
  el("student").value = paths.some((p) => p.student === id) ? id : paths[0].student;
  selection.student = Number(el("student").value);
  updateReturnLink();
  el("cohort").textContent =
    "题 " +
    problem +
    " · " +
    (index.names[skill] ?? "知识点 " + skill) +
    " · " +
    classes.length +
    " 个班 · " +
    paths.length +
    " 人 · " +
    analysis.stages.map((s) => s.label + " " + s.n + " 人").join(" → ");
  el("student").onchange = () => {
    selection.student = Number(el("student").value);
    updateReturnLink();
    activeOrder = activeBranch = activeNode = null;
    draw();
  };
  el("unzip").oninput = draw;
  const context =
    selection.horizon === 1
      ? "沿用首页的下一题筛选群体，这两幅论文参考图展示该群体的完整三题背景。"
      : "两幅图均沿用全部筛选后的同一群体，历史同伴参照也限于这些学生。";
  el("status").textContent = [...decoded.warnings, context].join(" ");
  draw();
}
async function exportFigure(button) {
  const svg = document.querySelector("#" + button.dataset.file + " svg");
  if (!svg) return;
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], {
    type: "image/svg+xml;charset=utf-8",
  });
  let file = blob;
  if (button.dataset.format === "png") {
    const img = new Image(),
      url = URL.createObjectURL(blob);
    img.src = url;
    try {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth * 2;
      canvas.height = img.naturalHeight * 2;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      file = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (!file) throw Error("图像导出失败。");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download =
    button.dataset.file + "-" + problem + "-" + el("student").value + "." + button.dataset.format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
for (const btn of document.querySelectorAll("[data-file]"))
  btn.onclick = () =>
    exportFigure(btn).catch((e) => {
      el("status").textContent = e.message;
    });
start().catch((e) => {
  el("status").textContent = e.message;
});
