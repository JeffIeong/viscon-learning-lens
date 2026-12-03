<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import type {
  DomainDefinition,
  DomainScore,
  StudentStage,
  StudentStageResult,
} from '../types/analytics';

const props = defineProps<{
  result: StudentStageResult;
  domains: DomainDefinition[];
  stageCount: number;
}>();
const emit = defineEmits<{ 'update:stageCount': [value: number] }>();
const host = ref<HTMLDivElement | null>(null);
const svgElement = ref<SVGSVGElement | null>(null);
const width = ref(528);
const scrollLeft = ref(0);
const hoveredPointKey = ref<string | null>(null);
const selectedPointKey = ref<string | null>(null);
const columnWidth = computed(() =>
  Math.max(176, width.value / Math.max(1, Math.floor(width.value / 176))),
);
const chartWidth = computed(() => props.domains.length * columnWidth.value);
const height = 128;
const colors = { up: '#16804a', down: '#b83a32', flat: '#7b838d' };
let observer: ResizeObserver | undefined;
let frame = 0;

interface StagePoint {
  key: string;
  domain: DomainDefinition;
  stage: StudentStage;
  score: DomainScore & { accuracy: number };
}
interface StageSegment {
  key: string;
  from: StagePoint;
  to: StagePoint;
  direction: 'up' | 'down' | 'flat';
}
const points = computed<StagePoint[]>(() =>
  props.domains.flatMap((domain) =>
    props.result.stages.flatMap((stage) => {
      const score = stage.scores[domain.id];
      return score?.accuracy != null
        ? [
            {
              key: `${domain.id}:${stage.index}`,
              domain,
              stage,
              score: { ...score, accuracy: score.accuracy },
            },
          ]
        : [];
    }),
  ),
);
const segments = computed<StageSegment[]>(() => {
  const byKey = new Map(points.value.map((point) => [point.key, point]));
  return points.value.flatMap((to) => {
    const from = byKey.get(`${to.domain.id}:${to.stage.index - 1}`);
    if (!from) return [];
    const delta = to.score.accuracy - from.score.accuracy;
    const direction = Math.abs(delta) < 1e-9 ? 'flat' : delta > 0 ? 'up' : 'down';
    return [{ key: to.key, from, to, direction }];
  });
});
const activePoint = computed(
  () =>
    points.value.find((point) => point.key === (hoveredPointKey.value ?? selectedPointKey.value)) ??
    null,
);
const visibleRange = computed(() => ({
  first: Math.floor((scrollLeft.value + 0.5) / columnWidth.value) + 1,
  last: Math.min(
    props.domains.length,
    Math.ceil((scrollLeft.value + width.value - 0.5) / columnWidth.value),
  ),
}));
const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;
function changeDescription(point: StagePoint): string {
  if (point.stage.index === 0) return '首个阶段';
  const previous = props.result.stages[point.stage.index - 1]?.scores[point.domain.id];
  if (previous?.accuracy == null) return '上一阶段无记录，不能计算变化';
  const delta = (point.score.accuracy - previous.accuracy) * 100;
  if (Math.abs(delta) < 1e-7) return '较上一阶段持平（0.0 个百分点）';
  return `较上一阶段${delta > 0 ? '提升' : '下降'} ${delta > 0 ? '+' : ''}${delta.toFixed(1)} 个百分点`;
}
function pointDescription(point: StagePoint): string {
  return `${point.domain.label}，阶段 ${point.stage.index + 1}，第 ${point.stage.startOrdinal}–${point.stage.endOrdinal} 题，${point.score.correct}/${point.score.total} 题首答正确，正确率 ${percent(point.score.accuracy)}；${changeDescription(point)}。`;
}
function selectPoint(point: StagePoint) {
  selectedPointKey.value = selectedPointKey.value === point.key ? null : point.key;
}
function scrollColumns(direction: number) {
  if (!host.value) return;
  const step = Math.max(1, Math.floor(width.value / columnWidth.value));
  host.value.scrollLeft += direction * step * columnWidth.value;
}
function revealDomain(domainId: string) {
  if (!host.value) return;
  const left = props.domains.findIndex((domain) => domain.id === domainId) * columnWidth.value;
  const right = left + columnWidth.value;
  if (left < host.value.scrollLeft) host.value.scrollLeft = left;
  else if (right > host.value.scrollLeft + host.value.clientWidth)
    host.value.scrollLeft = right - host.value.clientWidth;
}
function updatePointStyles() {
  if (!svgElement.value) return;
  const marks = d3.select(svgElement.value).selectAll<SVGGElement, StagePoint>('g.stage-point');
  marks.attr('aria-pressed', (point) => String(point.key === selectedPointKey.value));
  marks
    .select<SVGCircleElement>('circle.mark')
    .attr('r', (point) => (point.key === activePoint.value?.key ? 4.5 : 3))
    .attr('stroke', (point) => (point.key === activePoint.value?.key ? '#1c344b' : 'white'))
    .attr('stroke-width', (point) => (point.key === activePoint.value?.key ? 1.5 : 1));
}
function draw() {
  if (!svgElement.value) return;
  const svg = d3.select(svgElement.value).attr('width', chartWidth.value).attr('height', height);
  const left = 37,
    right = columnWidth.value - 13,
    top = 32,
    bottom = 104;
  const x = d3
    .scalePoint<number>()
    .domain(props.result.stages.map((stage) => stage.index))
    .range([left, right]);
  const y = d3.scaleLinear().domain([0, 1]).range([bottom, top]);
  const columns = svg
    .selectAll<SVGGElement, DomainDefinition>('g.domain-column')
    .data(props.domains, (domain) => domain.id)
    .join('g')
    .attr('class', 'domain-column')
    .attr('data-testid', 'stage-domain-column')
    .attr('data-domain-id', (domain) => domain.id)
    .attr('data-observed', (domain) =>
      String(points.value.some((point) => point.domain.id === domain.id)),
    )
    .attr('role', 'group')
    .attr('aria-label', (domain) => `${domain.label}的阶段正确率`)
    .attr('transform', (_domain, index) => `translate(${index * columnWidth.value},0)`);
  columns.each(function (domain) {
    const column = d3.select(this);
    const domainPoints = points.value.filter((point) => point.domain.id === domain.id);
    const domainSegments = segments.value.filter((segment) => segment.to.domain.id === domain.id);
    const total = d3.sum(domainPoints, (point) => point.score.total);
    const summary = `${domain.label}：${total} 题，${domainPoints.length}/${props.result.stages.length} 个阶段有记录`;
    column.attr('aria-label', summary);
    column
      .selectAll<SVGTitleElement, null>('title.column-summary')
      .data([null])
      .join('title')
      .attr('class', 'column-summary')
      .text(summary);
    column
      .selectAll<SVGRectElement, null>('rect.column-bounds')
      .data([null])
      .join('rect')
      .attr('class', 'column-bounds')
      .attr('width', columnWidth.value)
      .attr('height', height)
      .attr('fill', 'transparent')
      .attr('pointer-events', 'none');
    column
      .selectAll<SVGLineElement, null>('line.column-rule')
      .data([null])
      .join('line')
      .attr('class', 'column-rule')
      .attr('x1', columnWidth.value - 0.5)
      .attr('x2', columnWidth.value - 0.5)
      .attr('y1', 4)
      .attr('y2', height - 3)
      .attr('stroke', '#e3e7eb');
    column
      .selectAll<SVGTextElement, null>('text.domain-title')
      .data([null])
      .join('text')
      .attr('class', 'domain-title')
      .attr('x', 8)
      .attr('y', 15)
      .attr('font-size', 11)
      .attr('font-weight', 600)
      .attr('fill', '#30485a')
      .text(domain.label);
    column
      .selectAll<SVGTextElement, null>('text.domain-sample')
      .data([null])
      .join('text')
      .attr('class', 'domain-sample')
      .attr('x', columnWidth.value - 10)
      .attr('y', 15)
      .attr('text-anchor', 'end')
      .attr('font-size', 10)
      .attr('fill', '#646c74')
      .text(`${total} 题`);
    column
      .selectAll<SVGGElement, null>('g.grid')
      .data([null])
      .join('g')
      .attr('class', 'grid')
      .attr('pointer-events', 'none')
      .selectAll<SVGLineElement, number>('line')
      .data([0, 0.5, 1])
      .join('line')
      .attr('x1', left)
      .attr('x2', right)
      .attr('y1', y)
      .attr('y2', y)
      .attr('stroke', '#e3e7eb');
    column
      .selectAll<SVGGElement, null>('g.y-axis')
      .data([null])
      .join('g')
      .attr('class', 'y-axis')
      .attr('data-testid', 'stage-domain-y-axis')
      .attr('data-min', 0)
      .attr('data-max', 1)
      .attr('transform', `translate(${left},0)`)
      .call(
        d3
          .axisLeft(y)
          .tickValues([0, 0.5, 1])
          .tickFormat((value) => `${Number(value) * 100}%`)
          .tickSize(3),
      )
      .call((g) => g.selectAll('text').attr('font-size', 9).attr('fill', '#66717a'))
      .call((g) => g.selectAll('path,line').attr('stroke', '#cbd3da'));
    column
      .selectAll<SVGGElement, null>('g.x-axis')
      .data([null])
      .join('g')
      .attr('class', 'x-axis')
      .attr('data-testid', 'stage-domain-x-axis')
      .attr('transform', `translate(0,${bottom})`)
      .call(
        d3
          .axisBottom(x)
          .tickFormat((value) => String(value + 1))
          .tickSize(3),
      )
      .call((g) => g.selectAll('text').attr('font-size', 10).attr('fill', '#66717a'))
      .call((g) => g.selectAll('path,line').attr('stroke', '#cbd3da'));
    column
      .selectAll<SVGTextElement, null>('text.empty-domain')
      .data(domainPoints.length ? [] : [null])
      .join('text')
      .attr('class', 'empty-domain')
      .attr('x', (left + right) / 2)
      .attr('y', (top + bottom) / 2)
      .attr('text-anchor', 'middle')
      .attr('font-size', 11)
      .attr('fill', '#767e85')
      .text('无作答记录');
    column
      .selectAll<SVGGElement, null>('g.segments')
      .data([null])
      .join('g')
      .attr('class', 'segments')
      .attr('pointer-events', 'none')
      .selectAll<SVGLineElement, StageSegment>('line')
      .data(domainSegments, (segment) => segment.key)
      .join('line')
      .attr('data-testid', 'stage-segment')
      .attr('data-domain-id', domain.id)
      .attr('data-from-stage', (segment) => segment.from.stage.index)
      .attr('data-to-stage', (segment) => segment.to.stage.index)
      .attr('data-direction', (segment) => segment.direction)
      .attr('x1', (segment) => x(segment.from.stage.index)!)
      .attr('x2', (segment) => x(segment.to.stage.index)!)
      .attr('y1', (segment) => y(segment.from.score.accuracy))
      .attr('y2', (segment) => y(segment.to.score.accuracy))
      .attr('stroke', (segment) => colors[segment.direction])
      .attr('stroke-width', 2);
    const marks = column
      .selectAll<SVGGElement, null>('g.points')
      .data([null])
      .join('g')
      .attr('class', 'points')
      .selectAll<SVGGElement, StagePoint>('g.stage-point')
      .data(domainPoints, (point) => point.key)
      .join('g')
      .attr('class', 'stage-point')
      .attr('data-testid', 'stage-point')
      .attr('data-domain-id', domain.id)
      .attr('data-stage-index', (point) => point.stage.index)
      .attr('data-total', (point) => point.score.total)
      .attr('data-correct', (point) => point.score.correct)
      .attr('data-accuracy', (point) => point.score.accuracy)
      .attr(
        'transform',
        (point) => `translate(${x(point.stage.index)!},${y(point.score.accuracy)})`,
      )
      .attr('role', 'button')
      .attr('tabindex', 0)
      .attr('aria-label', pointDescription)
      .style('cursor', 'pointer')
      .on('pointerenter pointermove', (_event, point) => {
        hoveredPointKey.value = point.key;
      })
      .on('pointerleave', () => {
        hoveredPointKey.value = null;
      })
      .on('focus', (_event, point) => {
        hoveredPointKey.value = point.key;
        revealDomain(point.domain.id);
      })
      .on('blur', () => {
        hoveredPointKey.value = null;
      })
      .on('click', (_event, point) => selectPoint(point))
      .on('keydown', (event: KeyboardEvent, point) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectPoint(point);
        } else if (event.key === 'Escape') {
          selectedPointKey.value = null;
          hoveredPointKey.value = null;
        }
      });
    marks
      .selectAll<SVGCircleElement, StagePoint>('circle.hit-area')
      .data((point) => [point])
      .join('circle')
      .attr('class', 'hit-area')
      .attr('r', 9)
      .attr('fill', 'transparent');
    marks
      .selectAll<SVGCircleElement, StagePoint>('circle.mark')
      .data((point) => [point])
      .join('circle')
      .attr('class', 'mark')
      .attr('fill', '#4c6477')
      .attr('pointer-events', 'none');
    marks
      .selectAll<SVGTitleElement, StagePoint>('title')
      .data((point) => [point])
      .join('title')
      .text(pointDescription);
  });
  updatePointStyles();
}
function scheduleDraw() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}
watch([() => props.result, () => props.domains], () => {
  hoveredPointKey.value = null;
  selectedPointKey.value = null;
  void nextTick(scheduleDraw);
});
watch(width, scheduleDraw);
watch([activePoint, selectedPointKey], updatePointStyles);
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    const measured = entries[0]?.contentRect.width;
    if (measured && Math.abs(width.value - measured) > 0.5) width.value = measured;
  });
  if (host.value) observer.observe(host.value);
  scheduleDraw();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div class="student-stage-chart" data-testid="student-stage-chart">
    <div class="stage-toolbar">
      <span v-if="result.studentId !== null"
        >学生 <strong>{{ result.studentId }}</strong> · {{ result.totalEncounters }} 道首遇题</span
      >
      <span v-else>先选择一名学生</span>
      <label
        >阶段数
        <select
          :value="stageCount"
          aria-label="学习阶段数"
          :disabled="result.totalEncounters < 2"
          @change="emit('update:stageCount', Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="count in [2, 3, 4, 5, 6]" :key="count" :value="count">
            {{ count }} 段
          </option>
        </select>
      </label>
      <div class="change-key" aria-label="线段颜色表示正确率变化">
        <span><i class="up" />提升</span><span><i class="down" />下降</span
        ><span><i class="flat" />持平</span>
      </div>
    </div>
    <div v-if="result.stages.length" class="column-navigation">
      <span>阶段 → · 正确率 0–100%</span>
      <div>
        <button
          type="button"
          class="button-quiet"
          aria-label="查看前一组领域"
          :disabled="scrollLeft < 1"
          @click="scrollColumns(-1)"
        >
          ←
        </button>
        <span>{{ visibleRange.first }}–{{ visibleRange.last }} / {{ domains.length }} 领域</span>
        <button
          type="button"
          class="button-quiet"
          aria-label="查看后一组领域"
          :disabled="scrollLeft + width >= chartWidth - 1"
          @click="scrollColumns(1)"
        >
          →
        </button>
      </div>
    </div>
    <div
      ref="host"
      class="stage-chart-host"
      data-testid="stage-domain-scroll"
      role="region"
      aria-label="领域折线图，可左右滚动"
      :tabindex="result.stages.length ? 0 : -1"
      @scroll="scrollLeft = ($event.target as HTMLDivElement).scrollLeft"
    >
      <svg
        v-if="result.stages.length"
        ref="svgElement"
        class="stage-svg"
        role="group"
        aria-label="学生阶段正确率：每列一个领域，每列横轴为学习阶段，纵轴统一为零到百分之一百。"
      />
      <p v-else class="stage-empty">
        {{
          result.studentId === null
            ? '在左侧平行坐标或学生记录中选择一名学生，查看他的领域正确率如何随练习进程变化。'
            : '当前班级范围内没有该生的作答记录。'
        }}
      </p>
    </div>
    <div v-if="result.stages.length" class="stage-ranges" aria-label="所有领域共用的阶段范围">
      <span
        v-for="stage in result.stages"
        :key="stage.index"
        data-testid="stage-range"
        :data-stage-index="stage.index"
        :data-start-ordinal="stage.startOrdinal"
        :data-end-ordinal="stage.endOrdinal"
        :data-total="stage.problemIds.length"
      >
        阶段 {{ stage.index + 1 }}：第 {{ stage.startOrdinal }}–{{ stage.endOrdinal }} 题
      </span>
    </div>
    <div
      v-if="result.stages.length"
      class="stage-point-detail"
      data-testid="stage-point-detail"
      aria-live="polite"
    >
      <template v-if="activePoint">
        <strong>{{ activePoint.domain.label }} · 阶段 {{ activePoint.stage.index + 1 }}</strong>
        <span
          >{{ activePoint.score.correct }}/{{ activePoint.score.total }} 题首答正确 ·
          {{ percent(activePoint.score.accuracy) }}</span
        >
        <span>{{ changeDescription(activePoint) }}</span>
      </template>
      <span v-else>悬停或聚焦数据点查看正确题数、作答量与变化。</span>
    </div>
    <div v-if="result.stages.length" class="stage-note">
      <span v-if="result.stages.length === 1">仅 1 道题，暂无跨阶段变化可比较。</span>
      <span v-else-if="result.stages.length < result.requestedStageCount"
        >记录不足 {{ result.requestedStageCount }} 段，显示
        {{ result.stages.length }} 个非空阶段。</span
      >
      <span>按作答顺序等量分段 · 含当前题 · 缺失断线</span>
      <span>各阶段题目及题量可能不同；变化不等同于能力提升。</span>
    </div>
  </div>
</template>

<style scoped>
.student-stage-chart {
  min-width: 0;
}
.stage-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 11px;
  color: var(--muted);
}
.stage-toolbar strong {
  color: var(--control-strong);
}
.stage-toolbar label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.stage-toolbar select {
  min-height: 26px;
  padding: 3px 6px;
}
.change-key {
  display: flex;
  gap: 10px;
  margin-left: auto;
}
.change-key span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.change-key i {
  width: 15px;
  height: 2px;
}
.change-key .up {
  background: #16804a;
}
.change-key .down {
  background: #b83a32;
}
.change-key .flat {
  background: #7b838d;
}
.column-navigation {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 3px 0 2px;
  font-size: 10px;
  color: var(--muted);
}
.column-navigation > div {
  display: flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.column-navigation button {
  min-height: 25px;
  min-width: 25px;
  padding: 2px 5px;
}
.stage-chart-host {
  min-width: 0;
  width: 100%;
  overflow-x: auto;
  scrollbar-width: thin;
}
.stage-chart-host:focus-visible {
  outline: 2px solid #416780;
  outline-offset: 1px;
}
.stage-svg {
  display: block;
  max-width: none;
}
.stage-svg :deep(.stage-point:focus-visible) {
  outline: 2px solid #30485a;
  outline-offset: 3px;
}
.stage-ranges {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px 6px;
  padding: 4px 0;
  font-size: 10px;
  line-height: 1.5;
  color: var(--muted);
}
.stage-point-detail {
  min-height: 32px;
  display: flex;
  align-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px 10px;
  font-size: 11px;
  color: var(--muted);
  border-top: 1px solid #e5e9ec;
  padding: 4px 0;
}
.stage-point-detail strong {
  color: var(--control-strong);
  font-weight: 600;
}
.stage-note {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 14px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--muted);
}
.stage-empty {
  padding: 36px 18px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.7;
}
</style>
