<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import {
  ATTEMPT_LABELS,
  ATTEMPT_ORDER,
  FIRST_ACTION_LABELS,
  FIRST_ACTION_ORDER,
  NEXT_OUTCOME_LABELS,
  NEXT_OUTCOME_ORDER,
} from '../data/behavior';
import type { BehaviorFlowResult, BehaviorPath } from '../types/analytics';

// Frequency ribbons follow Parallel Sets (IEEE InfoVis 2005).
// Group-to-person exploration is inspired by QLens (IEEE VIS 2020).
// Each ribbon is a full category conjunction, not a sequence of within-question actions.
const props = defineProps<{
  result: BehaviorFlowResult;
  selectedPathId: string | null;
}>();
const emit = defineEmits<{ select: [id: string | null] }>();
const host = ref<HTMLDivElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const width = ref(500);
const height = 238;
const tooltip = ref<{ path: BehaviorPath; x: number; y: number } | null>(null);
const selectedPath = computed(() =>
  props.result.paths.find((path) => path.id === props.selectedPathId),
);
const sourceColor = (path: BehaviorPath) => (path.source === 'firstWrong' ? '#526fa4' : '#a77c40');
let observer: ResizeObserver | undefined;

interface FlowNode {
  key: string;
  label: string;
  count: number;
  y: number;
  used: number;
}
interface LayoutPath {
  path: BehaviorPath;
  positions: number[];
}

function description(path: BehaviorPath) {
  return `${FIRST_ACTION_LABELS[path.source]} → 输入 ${ATTEMPT_LABELS[path.attemptBand]} → 下一题${NEXT_OUTCOME_LABELS[path.outcome]}`;
}
function selectPath(path: BehaviorPath) {
  emit('select', props.selectedPathId === path.id ? null : path.id);
}
function showTooltip(event: MouseEvent | FocusEvent, path: BehaviorPath) {
  const bounds = (event.currentTarget as SVGGElement).getBoundingClientRect();
  const x = 'clientX' in event ? event.clientX : bounds.left;
  const y = 'clientY' in event ? event.clientY : bounds.bottom;
  tooltip.value = {
    path,
    x: Math.max(8, Math.min(window.innerWidth - 286, x + 12)),
    y: Math.max(8, Math.min(window.innerHeight - 140, y + 12)),
  };
}
function updateStyles() {
  if (!svg.value) return;
  const paths = d3.select(svg.value).selectAll<SVGGElement, LayoutPath>('g.behavior-path');
  paths.attr('aria-pressed', (d) => String(d.path.id === props.selectedPathId));
  paths
    .selectAll<SVGPathElement, LayoutPath>('path')
    .attr('fill', (d) => (d.path.id === props.selectedPathId ? '#28466d' : sourceColor(d.path)))
    .attr('fill-opacity', (d) =>
      d.path.id === props.selectedPathId ? 0.9 : props.selectedPathId ? 0.3 : 0.52,
    );
  paths.filter((d) => d.path.id === props.selectedPathId).raise();
}
function draw() {
  tooltip.value = null;
  if (!svg.value) return;
  const chartWidth = Math.max(460, width.value);
  const root = d3.select(svg.value).attr('width', chartWidth).attr('height', height);
  root.selectAll('*').remove();
  if (!props.result.total) return;
  const nodeWidths = [62, 48, 78];
  const nodeX = [1, (chartWidth - nodeWidths[1]) / 2, chartWidth - nodeWidths[2] - 1];
  const specifications = [
    FIRST_ACTION_ORDER.map((key) => ({ key, label: FIRST_ACTION_LABELS[key] })),
    ATTEMPT_ORDER.map((key) => ({ key, label: ATTEMPT_LABELS[key] })),
    NEXT_OUTCOME_ORDER.map((key) => ({ key, label: NEXT_OUTCOME_LABELS[key] })),
  ];
  const pathKeys = (path: BehaviorPath) => [path.source, path.attemptBand, path.outcome];
  const columns = specifications.map((nodes, column): FlowNode[] =>
    nodes
      .map((node) => ({
        ...node,
        count: d3.sum(
          props.result.paths.filter((path) => pathKeys(path)[column] === node.key),
          (path) => path.count,
        ),
        y: 0,
        used: 0,
      }))
      .filter((node) => node.count > 0),
  );
  const top = 29,
    bottom = height - 12,
    gap = 24;
  const maximumNodes = Math.max(...columns.map((nodes) => nodes.length));
  const unit = (bottom - top - gap * (maximumNodes - 1)) / props.result.total;
  columns.forEach((nodes) => {
    let y = top + (gap * (maximumNodes - nodes.length)) / 2;
    nodes.forEach((node) => {
      node.y = y;
      y += node.count * unit + gap;
    });
  });
  ['当前题首次行为', '当前题输入次数', '下一题首次结果'].forEach((label, column) => {
    root
      .append('text')
      .attr('x', column === 0 ? 1 : column === 2 ? chartWidth - 1 : chartWidth / 2)
      .attr('y', 12)
      .attr('text-anchor', column === 0 ? 'start' : column === 2 ? 'end' : 'middle')
      .attr('font-size', 11)
      .attr('fill', '#5e6970')
      .text(label);
  });
  const layouts: LayoutPath[] = props.result.paths.map((path) => ({
    path,
    positions: pathKeys(path).map((key, column) => {
      const node = columns[column].find((item) => item.key === key)!;
      const y = node.y + node.used * unit;
      node.used += path.count;
      return y;
    }),
  }));
  const ribbons = root
    .append('g')
    .attr('class', 'ribbons')
    .selectAll<SVGGElement, LayoutPath>('g')
    .data(layouts)
    .join('g')
    .attr('class', 'behavior-path')
    .attr('data-testid', 'behavior-path')
    .attr('data-path-id', (d) => d.path.id)
    .attr('data-count', (d) => d.path.count)
    .attr('role', 'button')
    .attr('tabindex', 0)
    .attr(
      'aria-label',
      (d) =>
        `${description(d.path)}，${d.path.count} 人，占当前 ${props.result.total} 人的 ${d3.format('.1%')(d.path.count / props.result.total)}`,
    )
    .style('cursor', 'pointer')
    .on('click', (_, d) => selectPath(d.path))
    .on('keydown', (event: KeyboardEvent, d) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectPath(d.path);
      }
      if (event.key === 'Escape') {
        tooltip.value = null;
        emit('select', null);
      }
    })
    .on('pointermove', (event, d) => showTooltip(event, d.path))
    .on('focus', (event, d) => showTooltip(event, d.path))
    .on('pointerleave', () => {
      tooltip.value = null;
    })
    .on('blur', () => {
      tooltip.value = null;
    });
  for (let column = 0; column < 2; column++) {
    ribbons
      .append('path')
      .attr('d', (d) => {
        const x0 = nodeX[column] + nodeWidths[column],
          x1 = nodeX[column + 1];
        const y0 = d.positions[column],
          y1 = d.positions[column + 1],
          h = d.path.count * unit;
        const dx = (x1 - x0) * 0.47;
        return `M${x0},${y0} C${x0 + dx},${y0} ${x1 - dx},${y1} ${x1},${y1} L${x1},${y1 + h} C${x1 - dx},${y1 + h} ${x0 + dx},${y0 + h} ${x0},${y0 + h} Z`;
      })
      .attr('stroke', 'white')
      .attr('stroke-width', 0.6);
  }
  const nodes = root.append('g').attr('pointer-events', 'none');
  columns.forEach((column, columnIndex) =>
    column.forEach((node) => {
      const x = nodeX[columnIndex],
        w = nodeWidths[columnIndex],
        h = node.count * unit;
      nodes
        .append('rect')
        .attr('x', x)
        .attr('y', node.y)
        .attr('width', w)
        .attr('height', h)
        .attr('fill', '#f2f4f4');
      const color =
        columnIndex === 0 ? (node.key === 'firstWrong' ? '#526fa4' : '#a77c40') : '#89979b';
      nodes
        .append('rect')
        .attr('x', x)
        .attr('y', node.y)
        .attr('width', 3)
        .attr('height', h)
        .attr('fill', color);
      nodes
        .append('text')
        .attr('x', x + w / 2)
        .attr('y', node.y + h / 2 - 4)
        .attr('text-anchor', 'middle')
        .attr('font-size', 12)
        .attr('fill', '#263138')
        .attr('paint-order', 'stroke')
        .attr('stroke', '#f2f4f4')
        .attr('stroke-width', 2)
        .text(node.label);
      nodes
        .append('text')
        .attr('x', x + w / 2)
        .attr('y', node.y + h / 2 + 12)
        .attr('text-anchor', 'middle')
        .attr('font-size', 11)
        .attr('fill', '#5e6970')
        .attr('paint-order', 'stroke')
        .attr('stroke', '#f2f4f4')
        .attr('stroke-width', 2)
        .text(`${node.count} 人`);
    }),
  );
  updateStyles();
}
watch([() => props.result, width], draw, { flush: 'post' });
watch(() => props.selectedPathId, updateStyles, { flush: 'post' });
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    width.value = entry.contentRect.width;
  });
  if (host.value) observer.observe(host.value);
  draw();
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div ref="host" class="behavior-flow" data-testid="behavior-flow">
    <div class="behavior-coverage">
      <span>{{ result.total }} 人未独立首答正确</span>
      <span v-if="result.skillId !== null"
        >同知识点 {{ result.skillId }} · 后续覆盖 {{ result.observedNextCount }} /
        {{ result.total }}</span
      >
      <span v-else>缺少知识点标注，后续状态记为无记录</span>
    </div>
    <div v-if="result.total" class="behavior-scroll">
      <svg
        ref="svg"
        role="group"
        aria-label="首个行为、整题输入次数与下一道同知识点题首答结果的联合人数"
      />
    </div>
    <div v-else class="behavior-empty">当前范围没有未独立首答正确的学生。</div>
    <div class="behavior-selection" aria-live="polite">
      <template v-if="selectedPath">
        <strong>选中 {{ selectedPath.count }} 人</strong>
        <span>{{ description(selectedPath) }}</span>
        <button type="button" class="button-quiet" @click="emit('select', null)">
          清除行为路径
        </button>
      </template>
      <span v-else>带宽表示联合人数；点选或用 Enter 选择路径。</span>
    </div>
    <Teleport to="body">
      <div
        v-if="tooltip"
        class="behavior-tooltip"
        role="tooltip"
        :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
      >
        <strong>{{ description(tooltip.path) }}</strong>
        <p>
          {{ tooltip.path.count }} / {{ result.total }} 人 ·
          {{ d3.format('.1%')(tooltip.path.count / result.total) }}
        </p>
        <span>学生 {{ tooltip.path.studentIds.join('、') }}</span>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.behavior-flow {
  min-width: 0;
}
.behavior-coverage {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  min-height: 23px;
  font-size: 11px;
  color: var(--muted);
}
.behavior-scroll {
  overflow: auto;
}
.behavior-scroll svg {
  display: block;
}
.behavior-empty {
  padding: 56px 12px;
  color: var(--muted);
  text-align: center;
}
.behavior-selection {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-height: 30px;
  margin-top: 4px;
  font-size: 11px;
  color: var(--muted);
}
.behavior-selection strong {
  color: #28466d;
  font-weight: 600;
}
.behavior-selection button {
  min-height: 25px;
  padding: 2px 4px;
  margin-left: auto;
  font-size: 11px;
}
:deep(.behavior-path:focus-visible) {
  outline: 2px solid #28466d;
  outline-offset: 2px;
}
:deep(.behavior-path:hover path) {
  fill-opacity: 0.78;
}
.behavior-tooltip {
  position: fixed;
  z-index: 200;
  width: 270px;
  max-height: 160px;
  overflow: hidden;
  padding: 10px 12px;
  border: 1px solid #cbd3d7;
  background: #fff;
  color: #263138;
  box-shadow: 0 3px 12px #26313814;
  font:
    12px/1.5 system-ui,
    sans-serif;
  pointer-events: none;
}
.behavior-tooltip p {
  margin: 6px 0;
}
.behavior-tooltip span {
  color: #5e6970;
  overflow-wrap: anywhere;
}
</style>
