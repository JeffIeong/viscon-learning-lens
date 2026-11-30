import { indexData, trace } from "./model.js";
import { drawPeerFigure, drawTransitionFigure, pathsFromAnchor } from "./paper-drawings.js";

const el = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
let index, paths, classes, problem, skill, activeOrder, activeBranch, activeNode;
function draw() {
  const current = paths.find((p) => p.student === Number(el("student").value));
  if (!current) return;
  drawPeerFigure(el("peer"), {
    index,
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
  const scope = query.get("scope") === "full" ? "full" : "demo";
  const response = await fetch("data/" + scope + ".json");
  if (!response.ok) throw Error("无法读取当前数据文件。请回到跨班探索选择案例，或先生成全量数据。");
  index = indexData(await response.json());
  classes = query.has("classes")
    ? query
        .get("classes")
        .split(",")
        .map(Number)
        .filter((c) => index.classes.includes(c))
    : index.classes;
  problem = Number(query.get("problem") ?? 61117);
  skill = Number(query.get("skill") ?? 47);
  if (!skill) throw Error("当前题缺少追踪知识点。请回到跨班探索选择带有知识点的题目。");
  const evidence = trace(index, problem, skill, classes);
  paths = pathsFromAnchor(index, evidence, skill);
  if (!paths.length) throw Error("当前条件没有可绘制的记录。请在跨班探索中调整范围。");
  const id = Number(query.get("student") ?? 81896);
  d3.select("#student")
    .selectAll("option")
    .data(paths)
    .join("option")
    .attr("value", (p) => p.student)
    .text((p) => p.student + " · 班 " + p.events[0].classId);
  el("student").value = paths.some((p) => p.student === id) ? id : paths[0].student;
  el("cohort").textContent =
    "题 " +
    problem +
    " · " +
    (index.names[skill] ?? "知识点 " + skill) +
    " · " +
    classes.length +
    " 个班 · " +
    paths.length +
    " 人";
  el("student").onchange = () => {
    activeOrder = activeBranch = activeNode = null;
    draw();
  };
  el("unzip").oninput = draw;
  el("status").textContent = "";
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
