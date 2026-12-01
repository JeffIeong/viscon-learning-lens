// Pure D3 v7 views. Each denominator is the supplied first-encounter record count.
// Rates are fractions in [0, 1], never normalized to the visible rows or class page.
const INK = "#2d302b";
const MUTED = "#77786d";
const PAPER = "#fffefa";
const GRID = "#e4e2d8";
const metrics = {
  affected: "未独立首答正确",
  firstIncorrect: "首次作答错误",
  hintFirst: "首次请求提示",
  stepsFirst: "首次请求分步帮助",
};
const observers = new WeakMap();
let serial = 0;
const styles = `
.domain-viz{position:relative;min-width:0;color:${INK};font:inherit}
.domain-viz .dv-scroll{overflow:auto;scrollbar-width:thin;background:${PAPER}}
.domain-viz svg{display:block;max-width:none;font-family:inherit}
.domain-viz svg text{font-family:inherit}
.domain-viz [role=button]{cursor:pointer;outline:none}
.domain-viz .dv-matrix-row:focus-visible .dv-row-outline{stroke:${INK};stroke-width:2}
.domain-viz .dv-cell:focus-visible .dv-cell-outline{stroke:${INK};stroke-width:2}
.domain-viz .dv-tile:focus-visible .dv-tile-outline{stroke:${INK};stroke-width:3}
.domain-viz .dv-tooltip{position:fixed;z-index:1200;pointer-events:none;max-width:350px;padding:12px 14px;border:1px solid #d7d5c9;border-radius:3px;box-shadow:0 4px 16px #20271f16;background:#fffefa;color:${INK};font-size:13px;line-height:1.65;font-family:inherit;white-space:pre-line}
.domain-viz .dv-empty{padding:40px 18px;color:${MUTED};font-size:14px;text-align:center;border-block:1px solid ${GRID}}
`;

/** Fixed 0–100% color mapping shared with the page legend. */
export function colorForRate(rate) {
  if (rate == null || !Number.isFinite(Number(rate))) return "#e9e9e2";
  return d3.interpolateYlOrRd(0.06 + 0.86 * Math.max(0, Math.min(1, Number(rate))));
}

function hostNode(container) {
  return typeof container?.node === "function"
    ? container.node()
    : typeof container === "string"
      ? document.querySelector(container)
      : container;
}
function setup(container) {
  const host = hostNode(container);
  if (!host) throw new Error("找不到领域图表容器。");
  observers.get(host)?.disconnect();
  observers.delete(host);
  const selection = d3.select(host);
  selection.selectAll("*").remove();
  const frame = selection.append("div").attr("class", "domain-viz");
  frame.append("style").text(styles);
  const tooltip = frame
    .append("div")
    .attr("class", "dv-tooltip")
    .attr("role", "tooltip")
    .attr("id", "domain-tooltip-" + ++serial)
    .style("display", "none");
  const width = Math.round(frame.node().getBoundingClientRect().width || host.clientWidth || 680);
  return { host, frame, tooltip, width, uid: "domain-chart-" + serial };
}
function responsive(host, width, draw, options) {
  if (typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(() => {
    if (!host.isConnected) {
      observer.disconnect();
      observers.delete(host);
      return;
    }
    const next = Math.round(
      host.querySelector(".domain-viz")?.getBoundingClientRect().width || host.clientWidth,
    );
    if (next > 0 && Math.abs(next - width) > 2) draw(host, options);
  });
  observer.observe(host);
  observers.set(host, observer);
}
function activate(selection, callback) {
  selection
    .attr("role", "button")
    .attr("tabindex", 0)
    .on("click", callback)
    .on("keydown", function (event, datum) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        callback.call(this, event, datum);
      }
    });
}
const number = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);
const fmt = (value) => number(value).toLocaleString("zh-CN");
const percent = (rate) => Math.round(100 * rate) + "%";
const metricKey = (metric) => (Object.hasOwn(metrics, metric) ? metric : "affected");
function values(row, metric) {
  const n = number(row?.n),
    value = number(row?.counts?.[metric]);
  return { n, value, rate: n ? value / n : null };
}
function getCell(row, classId) {
  return (
    row.cells?.get(classId) ??
    row.cells?.get(Number(classId)) ??
    row.cells?.get(String(classId)) ?? { n: 0, counts: {} }
  );
}
function description(row, cell, metric, minN, classId) {
  const { n, value, rate } = values(cell, metric);
  const lines = [
    row.label || row.name || "未命名",
    classId === undefined ? "当前所选班级合计" : "班级 " + classId,
  ];
  if (!n) lines.push("未观察到首遇记录；此格不是 0%。");
  else {
    lines.push(metrics[metric] + "：" + fmt(value) + " / " + fmt(n) + "（" + percent(rate) + "）");
    lines.push("分母：" + fmt(n) + " 条班级 × 学生 × 题目的首遇记录");
    if (n < minN) lines.push("低样本：" + fmt(n) + " < " + fmt(minN) + "，比例仅供查看。");
    if (cell.studentN != null)
      lines.push("涉及学生 " + fmt(cell.studentN) + " 人；具体题 " + fmt(cell.problemN) + " 道");
  }
  if (row.custom) lines.push("自定义分析领域");
  lines.push("点击或按回车 / 空格选择此行。");
  return lines.join("\n");
}
function showTip(tooltip, text, event, element) {
  tooltip.node().textContent = text;
  tooltip.style("display", "block");
  const bounds = element.getBoundingClientRect(),
    tip = tooltip.node().getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
  const x = Number.isFinite(event?.clientX) ? event.clientX : bounds.left + Math.min(bounds.width, 100);
  const y = Number.isFinite(event?.clientY) ? event.clientY : bounds.top + Math.min(bounds.height, 42);
  tooltip
    .style("left", Math.max(8, Math.min(viewportWidth - tip.width - 8, x + 15)) + "px")
    .style("top", Math.max(8, Math.min(viewportHeight - tip.height - 8, y + 15)) + "px");
}
function textFit(selection, text, width) {
  const full = String(text ?? "");
  selection.text(full);
  const element = selection.node();
  const length = () =>
    typeof element.getComputedTextLength === "function"
      ? element.getComputedTextLength()
      : [...element.textContent].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 14 : 7.5), 0);
  if (length() <= width) return;
  const characters = [...full];
  let lo = 0,
    hi = characters.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    selection.text(characters.slice(0, mid).join("") + "…");
    if (length() <= width) lo = mid;
    else hi = mid - 1;
  }
  selection.text(characters.slice(0, lo).join("") + "…");
}
function labelColor(rate) {
  const c = d3.rgb(colorForRate(rate));
  const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
  const blackContrast = (luminance + 0.05) / 0.05;
  const whiteContrast = 1.05 / (luminance + 0.05);
  return blackContrast >= whiteContrast ? "#000000" : "#ffffff";
}

export function drawDomainMatrix(container, options = {}) {
  const { rows = [], classes = [], selectedId, onSelect = () => {} } = options;
  const metric = metricKey(options.metric),
    minN = number(options.minN);
  const { host, frame, tooltip, width: measuredWidth, uid } = setup(container);
  frame.classed("domain-matrix", true);
  if (!rows.length || !classes.length) {
    frame
      .append("p")
      .attr("class", "dv-empty")
      .text(!classes.length ? "选择班级后显示领域分布。" : "当前范围没有可显示的领域或知识点。");
    return;
  }
  const width = Math.max(measuredWidth, 580, 200 + classes.length * 56);
  const labelWidth = Math.min(242, Math.max(184, width * 0.25));
  const right = 8,
    top = 57,
    rowHeight = 57;
  const cellWidth = (width - labelWidth - right) / classes.length;
  const height = top + rows.length * rowHeight + 2;
  const scroll = frame
    .append("div")
    .attr("class", "dv-scroll")
    .style("max-height", "min(72vh, 760px)")
    .attr("tabindex", 0)
    .attr("aria-label", "领域与班级热力图，可滚动查看");
  scroll.on("scroll", () => tooltip.style("display", "none"));
  const svg = scroll
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "group")
    .attr("aria-label", metrics[metric] + "比例：行是领域或知识点，列是班级；固定 0% 到 100% 色阶");
  const pattern = svg
    .append("defs")
    .append("pattern")
    .attr("id", uid + "-missing")
    .attr("width", 7)
    .attr("height", 7)
    .attr("patternUnits", "userSpaceOnUse");
  pattern.append("rect").attr("width", 7).attr("height", 7).attr("fill", "#f0f0e9");
  pattern
    .append("path")
    .attr("d", "M-1,1L1,-1M0,7L7,0M6,8L8,6")
    .attr("stroke", "#dddfd6")
    .attr("stroke-width", 1);
  svg
    .append("text")
    .attr("x", 12)
    .attr("y", 31)
    .style("font-size", "13px")
    .style("fill", MUTED)
    .text("领域 / 知识点");
  classes.forEach((classId, i) => {
    const x = labelWidth + (i + 0.5) * cellWidth;
    svg
      .append("text")
      .attr("x", x)
      .attr("y", 22)
      .attr("text-anchor", "middle")
      .style("font-size", "13px")
      .style("fill", MUTED)
      .text("班级");
    svg
      .append("text")
      .attr("x", x)
      .attr("y", 42)
      .attr("text-anchor", "middle")
      .style("font-size", "14px")
      .style("font-weight", 600)
      .style("fill", INK)
      .text(classId);
  });
  const rowGroups = svg
    .append("g")
    .selectAll("g")
    .data(rows)
    .join("g")
    .attr("class", "dv-matrix-row")
    .attr("transform", (_, i) => `translate(0,${top + i * rowHeight})`)
    .attr("data-domain-row", (row) => String(row.id))
    .attr("data-domain", (row) => String(row.id))
    .attr("aria-pressed", (row) => selectedId !== undefined && row.id === selectedId)
    .attr("aria-label", (row) => row.label + "；合计 " + fmt(row.n) + " 条首遇记录；按回车选择");
  activate(rowGroups, (_, row) => onSelect(row.id));
  rowGroups.each(function (row) {
    const group = d3.select(this),
      selected = selectedId !== undefined && row.id === selectedId;
    group
      .append("rect")
      .attr("width", labelWidth)
      .attr("height", rowHeight)
      .attr("fill", selected ? "#faf1dc" : PAPER);
    group
      .append("rect")
      .attr("x", 1)
      .attr("y", 8)
      .attr("width", 4)
      .attr("height", rowHeight - 16)
      .attr("fill", selected ? INK : "none");
    const name = group
      .append("text")
      .attr("x", 13)
      .attr("y", 24)
      .style("font-size", "14px")
      .style("font-weight", selected ? 650 : 500)
      .style("fill", INK);
    textFit(name, row.label || row.name || "未命名", labelWidth - 26);
    name.append("title").text(row.label || row.name || "未命名");
    group
      .append("text")
      .attr("x", 13)
      .attr("y", 44)
      .style("font-size", "13px")
      .style("fill", MUTED)
      .text(fmt(row.n) + " 条首遇记录");
    classes.forEach((classId, i) => {
      const cell = getCell(row, classId),
        { n, value, rate } = values(cell, metric),
        lowN = n > 0 && n < minN;
      const text = description(row, cell, metric, minN, classId);
      const mark = group
        .append("g")
        .attr("class", "dv-cell")
        .attr("transform", `translate(${labelWidth + i * cellWidth},0)`)
        .attr("data-domain-cell", String(row.id) + "/" + classId)
        .attr("data-class", classId)
        .attr("data-n", n)
        .attr("data-numerator", value)
        .attr("data-rate", rate == null ? "" : rate)
        .attr("data-low-sample", lowN)
        .attr("data-observed", n > 0)
        .attr("aria-label", text)
        .attr("aria-describedby", tooltip.attr("id"))
        .attr("aria-pressed", selected);
      activate(mark, (event) => {
        event.stopPropagation();
        onSelect(row.id);
      });
      mark
        .append("rect")
        .attr("x", 1)
        .attr("y", 1)
        .attr("width", cellWidth - 2)
        .attr("height", rowHeight - 2)
        .attr("fill", n ? colorForRate(rate) : `url(#${uid}-missing)`)
        .attr("stroke", lowN ? "#817d6c" : GRID)
        .attr("stroke-width", lowN ? 1.4 : 0.6)
        .attr("stroke-dasharray", lowN ? "4 3" : null);
      mark
        .append("text")
        .attr("x", cellWidth / 2)
        .attr("y", rowHeight / 2 + 5)
        .attr("text-anchor", "middle")
        .style("font-size", "15px")
        .style("font-weight", 500)
        .style("fill", n ? labelColor(rate) : "#8a8d82")
        .text(n ? percent(rate) : "—");
      mark
        .append("rect")
        .attr("class", "dv-cell-outline")
        .attr("x", 1.5)
        .attr("y", 1.5)
        .attr("width", cellWidth - 3)
        .attr("height", rowHeight - 3)
        .attr("fill", "none")
        .attr("stroke", "none")
        .attr("pointer-events", "none");
      mark.append("title").text(text);
      mark
        .on("mouseenter", function (event) {
          showTip(tooltip, text, event, this);
        })
        .on("mousemove", function (event) {
          showTip(tooltip, text, event, this);
        })
        .on("focus", function (event) {
          showTip(tooltip, text, event, this);
        })
        .on("mouseleave", () => tooltip.style("display", "none"))
        .on("blur", () => tooltip.style("display", "none"))
        .on("keydown.tooltip", (event) => {
          if (event.key === "Escape") tooltip.style("display", "none");
        });
    });
    group
      .append("line")
      .attr("x1", 0)
      .attr("x2", labelWidth)
      .attr("y1", rowHeight - 0.5)
      .attr("y2", rowHeight - 0.5)
      .attr("stroke", GRID);
    group
      .append("rect")
      .attr("class", "dv-row-outline")
      .attr("x", 0.8)
      .attr("y", 0.8)
      .attr("width", width - 1.6)
      .attr("height", rowHeight - 1.6)
      .attr("fill", "none")
      .attr("stroke", "none")
      .attr("pointer-events", "none");
  });
  rowGroups
    .on("focus", function (event, row) {
      showTip(tooltip, description(row, row, metric, minN), event, this);
    })
    .on("blur", () => tooltip.style("display", "none"));
  responsive(host, measuredWidth, drawDomainMatrix, options);
}

export function drawDomainTreemap(container, options = {}) {
  const { rows = [], selectedId, onSelect = () => {} } = options;
  const metric = metricKey(options.metric),
    minN = number(options.minN);
  const { host, frame, tooltip, width: measuredWidth, uid } = setup(container);
  frame.classed("domain-treemap", true);
  const included = rows.filter((row) => number(row.n) > 0);
  if (!included.length) {
    frame.append("p").attr("class", "dv-empty").text("当前范围没有首遇记录，无法绘制面积分布。");
    return;
  }
  const width = Math.max(580, measuredWidth),
    height = Math.max(360, Math.min(500, width * 0.56));
  const scroll = frame
    .append("div")
    .attr("class", "dv-scroll")
    .attr("tabindex", 0)
    .attr("aria-label", "领域矩形树图，可滚动查看");
  scroll.on("scroll", () => tooltip.style("display", "none"));
  const svg = scroll
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "group")
    .attr("aria-label", "面积表示首遇记录数；颜色表示" + metrics[metric] + "比例，固定 0% 到 100% 色阶");
  // Only n and a stable identity tie-breaker affect geometry. Metric and selection do not.
  const hierarchy = d3
    .hierarchy({ children: included })
    .sum((row) => number(row.n))
    .sort((a, b) => b.value - a.value || String(a.data.id).localeCompare(String(b.data.id)));
  d3.treemap().tile(d3.treemapSquarify).size([width, height]).paddingInner(3).paddingOuter(1).round(false)(
    hierarchy,
  );
  const defs = svg.append("defs");
  const tiles = svg
    .append("g")
    .selectAll("g")
    .data(hierarchy.leaves())
    .join("g")
    .attr("class", "dv-tile")
    .attr("transform", (leaf) => `translate(${leaf.x0},${leaf.y0})`)
    .attr("data-domain-tile", (leaf) => String(leaf.data.id))
    .attr("data-domain", (leaf) => String(leaf.data.id))
    .attr("data-n", (leaf) => leaf.value)
    .attr("data-rate", (leaf) => values(leaf.data, metric).rate)
    .attr("data-low-sample", (leaf) => leaf.value < minN)
    .attr("aria-pressed", (leaf) => selectedId !== undefined && leaf.data.id === selectedId)
    .attr("aria-label", (leaf) => description(leaf.data, leaf.data, metric, minN));
  activate(tiles, (_, leaf) => onSelect(leaf.data.id));
  tiles.each(function (leaf, i) {
    const tile = d3.select(this),
      row = leaf.data,
      w = leaf.x1 - leaf.x0,
      h = leaf.y1 - leaf.y0;
    const { n, rate } = values(row, metric),
      selected = selectedId !== undefined && row.id === selectedId;
    const foreground = labelColor(rate),
      clipId = uid + "-tile-" + i;
    defs
      .append("clipPath")
      .attr("id", clipId)
      .append("rect")
      .attr("width", Math.max(0, w - 18))
      .attr("height", Math.max(0, h - 14))
      .attr("x", 9)
      .attr("y", 7);
    tile.append("rect").attr("width", w).attr("height", h).attr("fill", colorForRate(rate));
    tile
      .append("rect")
      .attr("class", "dv-tile-outline")
      .attr("x", 1.5)
      .attr("y", 1.5)
      .attr("width", Math.max(0, w - 3))
      .attr("height", Math.max(0, h - 3))
      .attr("fill", "none")
      .attr("stroke", selected ? INK : "none")
      .attr("stroke-width", selected ? 3 : 1.4);
    if (n < minN) {
      const inset = selected ? 5.5 : 1.5;
      tile
        .append("rect")
        .attr("class", "dv-low-sample-outline")
        .attr("x", inset)
        .attr("y", inset)
        .attr("width", Math.max(0, w - inset * 2))
        .attr("height", Math.max(0, h - inset * 2))
        .attr("fill", "none")
        .attr("stroke", foreground)
        .attr("stroke-opacity", 0.75)
        .attr("stroke-width", 1.4)
        .attr("stroke-dasharray", "4 3")
        .attr("pointer-events", "none");
    }
    const labels = tile.append("g").attr("clip-path", `url(#${clipId})`).attr("pointer-events", "none");
    if (w >= 64 && h >= 34) {
      const name = labels
        .append("text")
        .attr("x", 12)
        .attr("y", 27)
        .style("font-size", "14px")
        .style("font-weight", 600)
        .style("fill", foreground);
      textFit(name, row.label || row.name || "未命名", w - 24);
    }
    if (w >= 74 && h >= 80)
      labels
        .append("text")
        .attr("x", 12)
        .attr("y", 64)
        .style("font-size", w > 180 && h > 120 ? "28px" : "23px")
        .style("font-weight", 500)
        .style("fill", foreground)
        .text(percent(rate));
    if (w >= 130 && h >= 111)
      labels
        .append("text")
        .attr("x", 12)
        .attr("y", 91)
        .style("font-size", "13px")
        .style("fill", foreground)
        .text(fmt(n) + " 条首遇记录");
    tile.append("title").text(description(row, row, metric, minN));
  });
  tiles
    .on("mouseenter", function (event, leaf) {
      showTip(tooltip, description(leaf.data, leaf.data, metric, minN), event, this);
    })
    .on("mousemove", function (event, leaf) {
      showTip(tooltip, description(leaf.data, leaf.data, metric, minN), event, this);
    })
    .on("focus", function (event, leaf) {
      showTip(tooltip, description(leaf.data, leaf.data, metric, minN), event, this);
    })
    .on("mouseleave", () => tooltip.style("display", "none"))
    .on("blur", () => tooltip.style("display", "none"));
  responsive(host, measuredWidth, drawDomainTreemap, options);
}
