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
const width = ref(800);
const focusedDomainId = ref<string | null>(null);
const hoveredPointKey = ref<string | null>(null);
const selectedPointKey = ref<string | null>(null);
const height = 244;
const colors = { up: '#16804a', down: '#b83a32', flat: '#7b838d' };
const patterns = ['', '7 3', '2 3', '9 3 2 3', '4 2', '10 3', '3 3 1 3', '1 3'];
const symbols = [
  d3.symbolCircle,
  d3.symbolSquare,
  d3.symbolTriangle,
  d3.symbolDiamond,
  d3.symbolCross,
  d3.symbolStar,
  d3.symbolWye,
];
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
  domain: DomainDefinition;
  from: StagePoint;
  to: StagePoint;
  direction: 'up' | 'down' | 'flat';
}

const observedDomains = computed(() =>
  props.domains.filter((domain) =>
    props.result.stages.some((stage) => stage.scores[domain.id]?.accuracy != null),
  ),
);
const visibleDomains = computed(() =>
  observedDomains.value.filter(
    (domain) => focusedDomainId.value === null || domain.id === focusedDomainId.value,
  ),
);
const points = computed<StagePoint[]>(() =>
  visibleDomains.value.flatMap((domain) =>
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
    return [{ key: to.key, domain: to.domain, from, to, direction }];
  });
});
const activePoint = computed(
  () =>
    points.value.find((point) => point.key === (hoveredPointKey.value ?? selectedPointKey.value)) ??
    null,
);
const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;
const domainPosition = (domainId: string) =>
  Math.max(
    0,
    props.domains.findIndex((domain) => domain.id === domainId),
  );
const pattern = (domainId: string) => patterns[domainPosition(domainId) % patterns.length];
const symbol = (domainId: string, size = 36) =>
  d3
    .symbol()
    .type(symbols[domainPosition(domainId) % symbols.length]!)
    .size(size)() ?? '';
const isObserved = (domainId: string) =>
  observedDomains.value.some((domain) => domain.id === domainId);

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

function focusDomain(domainId: string | null) {
  focusedDomainId.value = focusedDomainId.value === domainId ? null : domainId;
  hoveredPointKey.value = null;
  selectedPointKey.value = null;
}

function selectPoint(point: StagePoint) {
  selectedPointKey.value = selectedPointKey.value === point.key ? null : point.key;
}

function updatePointStyles() {
  if (!svgElement.value) return;
  const currentKey = activePoint.value?.key ?? null;
  const marks = d3.select(svgElement.value).selectAll<SVGGElement, StagePoint>('g.stage-point');
  marks.attr('aria-pressed', (point) => String(point.key === selectedPointKey.value));
  marks
    .select<SVGPathElement>('path')
    .attr('stroke', (point) => (point.key === currentKey ? '#1c344b' : 'white'))
    .attr('stroke-width', (point) => (point.key === currentKey ? 1.6 : 1))
    .attr('d', (point) => symbol(point.domain.id, point.key === currentKey ? 70 : 40));
}

function draw() {
  if (!svgElement.value) return;
  const chartWidth = Math.max(320, width.value);
  const svg = d3.select(svgElement.value).attr('width', chartWidth).attr('height', height);
  const left = 46,
    right = chartWidth - 42,
    top = 26,
    bottom = 184;
  const x = d3
    .scalePoint<number>()
    .domain(props.result.stages.map((stage) => stage.index))
    .range([left, right]);
  const y = d3.scaleLinear().domain([0, 1]).range([bottom, top]);

  svg
    .selectAll<SVGGElement, null>('g.stage-grid')
    .data([null])
    .join('g')
    .attr('class', 'stage-grid')
    .attr('pointer-events', 'none')
    .selectAll<SVGLineElement, number>('line')
    .data([0, 0.5, 1])
    .join('line')
    .attr('x1', left)
    .attr('x2', right)
    .attr('y1', y)
    .attr('y2', y)
    .attr('stroke', '#e3e7eb')
    .attr('stroke-width', 1);

  const axes = svg
    .selectAll<SVGGElement, null>('g.stage-axes')
    .data([null])
    .join('g')
    .attr('class', 'stage-axes')
    .attr('pointer-events', 'none')
    .selectAll<SVGGElement, StudentStage>('g.stage-axis')
    .data(props.result.stages, (stage) => stage.index)
    .join('g')
    .attr('class', 'stage-axis')
    .attr('data-testid', 'stage-axis')
    .attr('data-stage-index', (stage) => stage.index)
    .attr('data-start-ordinal', (stage) => stage.startOrdinal)
    .attr('data-end-ordinal', (stage) => stage.endOrdinal)
    .attr('data-total', (stage) => stage.problemIds.length)
    .attr('transform', (stage) => `translate(${x(stage.index) ?? left},0)`);
  axes.each(function (stage) {
    const axis = d3.select(this);
    axis
      .selectAll<SVGGElement, null>('g.scale')
      .data([null])
      .join('g')
      .attr('class', 'scale')
      .call(
        d3
          .axisLeft(y)
          .tickValues([0, 0.5, 1])
          .tickFormat((value) => `${Number(value) * 100}%`)
          .tickSize(3),
      )
      .call((g) => g.selectAll('text').attr('fill', '#66717a').attr('font-size', 10))
      .call((g) => g.selectAll('path,line').attr('stroke', '#cbd3da'));
    axis
      .selectAll<SVGTextElement, null>('text.stage-label')
      .data([null])
      .join('text')
      .attr('class', 'stage-label')
      .attr('x', 0)
      .attr('y', 208)
      .attr('text-anchor', 'middle')
      .attr('font-size', 11)
      .attr('fill', '#30485a')
      .text(`阶段 ${stage.index + 1} · ${stage.problemIds.length} 题`);
    axis
      .selectAll<SVGTextElement, null>('text.ordinal-label')
      .data([null])
      .join('text')
      .attr('class', 'ordinal-label')
      .attr('x', 0)
      .attr('y', 226)
      .attr('text-anchor', 'middle')
      .attr('font-size', 10)
      .attr('fill', '#646c74')
      .text(`第 ${stage.startOrdinal}–${stage.endOrdinal} 题`);
  });

  svg
    .selectAll<SVGGElement, null>('g.stage-segments')
    .data([null])
    .join('g')
    .attr('class', 'stage-segments')
    .attr('pointer-events', 'none')
    .selectAll<SVGLineElement, StageSegment>('line')
    .data(segments.value, (segment) => segment.key)
    .join('line')
    .attr('data-testid', 'stage-segment')
    .attr('data-domain-id', (segment) => segment.domain.id)
    .attr('data-from-stage', (segment) => segment.from.stage.index)
    .attr('data-to-stage', (segment) => segment.to.stage.index)
    .attr('data-direction', (segment) => segment.direction)
    .attr('x1', (segment) => x(segment.from.stage.index) ?? left)
    .attr('x2', (segment) => x(segment.to.stage.index) ?? left)
    .attr('y1', (segment) => y(segment.from.score.accuracy))
    .attr('y2', (segment) => y(segment.to.score.accuracy))
    .attr('stroke', (segment) => colors[segment.direction])
    .attr('stroke-dasharray', (segment) => pattern(segment.domain.id))
    .attr('stroke-width', focusedDomainId.value ? 2.4 : 1.7)
    .attr('stroke-opacity', focusedDomainId.value ? 1 : 0.8);

  const marks = svg
    .selectAll<SVGGElement, null>('g.stage-points')
    .data([null])
    .join('g')
    .attr('class', 'stage-points')
    .selectAll<SVGGElement, StagePoint>('g.stage-point')
    .data(points.value, (point) => point.key)
    .join('g')
    .attr('class', 'stage-point')
    .attr('data-testid', 'stage-point')
    .attr('data-domain-id', (point) => point.domain.id)
    .attr('data-stage-index', (point) => point.stage.index)
    .attr('data-total', (point) => point.score.total)
    .attr('data-correct', (point) => point.score.correct)
    .attr('data-accuracy', (point) => point.score.accuracy)
    .attr(
      'transform',
      (point) => `translate(${x(point.stage.index) ?? left},${y(point.score.accuracy)})`,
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
    .attr('r', 8)
    .attr('fill', 'transparent');
  marks
    .selectAll<SVGPathElement, StagePoint>('path')
    .data((point) => [point])
    .join('path')
    .attr('fill', '#4c6477')
    .attr('pointer-events', 'none');
  marks
    .selectAll<SVGTitleElement, StagePoint>('title')
    .data((point) => [point])
    .join('title')
    .text(pointDescription);

  svg
    .selectAll<SVGGElement, null>('g.stage-values')
    .data([null])
    .join('g')
    .attr('class', 'stage-values')
    .attr('pointer-events', 'none')
    .selectAll<SVGTextElement, StagePoint>('text')
    .data(focusedDomainId.value ? points.value : [], (point) => point.key)
    .join('text')
    .attr('x', (point) => x(point.stage.index) ?? left)
    .attr('y', (point) => y(point.score.accuracy) - 10)
    .attr('text-anchor', (point) =>
      point.stage.index === 0
        ? 'start'
        : point.stage.index === props.result.stages.length - 1
          ? 'end'
          : 'middle',
    )
    .attr('font-size', 10)
    .attr('fill', '#30485a')
    .text(
      (point) => `${percent(point.score.accuracy)} · ${point.score.correct}/${point.score.total}`,
    );
  updatePointStyles();
}

function scheduleDraw() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}
watch([() => props.result, () => props.domains], () => {
  if (focusedDomainId.value && !isObserved(focusedDomainId.value)) focusedDomainId.value = null;
  hoveredPointKey.value = null;
  selectedPointKey.value = null;
  void nextTick(scheduleDraw);
});
watch(
  () => props.result.studentId,
  () => {
    focusedDomainId.value = null;
  },
);
watch([focusedDomainId, width], scheduleDraw);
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
    <div v-if="result.stages.length" class="stage-domains" aria-label="选择要追踪的领域">
      <button
        type="button"
        class="button-quiet"
        :aria-pressed="focusedDomainId === null"
        @click="focusDomain(null)"
      >
        全部领域
      </button>
      <button
        v-for="domain in domains"
        :key="domain.id"
        type="button"
        class="button-quiet"
        data-testid="stage-domain-filter"
        :data-domain-id="domain.id"
        :aria-pressed="focusedDomainId === domain.id"
        :disabled="!isObserved(domain.id)"
        @click="focusDomain(domain.id)"
      >
        <svg width="28" height="12" aria-hidden="true">
          <line
            x1="0"
            x2="28"
            y1="6"
            y2="6"
            stroke="currentColor"
            :stroke-dasharray="pattern(domain.id)"
          />
          <path :d="symbol(domain.id, 24)" transform="translate(14,6)" fill="currentColor" /></svg
        >{{ domain.label }}
      </button>
    </div>
    <div ref="host" class="stage-chart-host">
      <svg
        v-if="result.stages.length"
        ref="svgElement"
        class="stage-svg"
        role="group"
        aria-label="学生阶段正确率：每根竖轴是一个阶段，每条线是一个领域，刻度为零到百分之一百。"
      />
      <p v-else class="stage-empty">
        {{
          result.studentId === null
            ? '在左侧平行坐标或学生记录中选择一名学生，查看他的领域正确率如何随练习进程变化。'
            : '当前班级范围内没有该生的作答记录。'
        }}
      </p>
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
      <span v-else>每线一个领域；点击领域名称单独追踪，悬停或聚焦数据点查看分子、分母和变化。</span>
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
  gap: 8px 18px;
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
  gap: 12px;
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
.stage-domains {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 5px;
  margin: 7px 0 2px;
}
.stage-domains button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 25px;
  padding: 3px 6px;
  font-size: 10px;
  font-weight: 500;
}
.stage-domains button[aria-pressed='true'] {
  background: var(--control-active);
  border-color: #aebbc5;
}
.stage-domains button:disabled {
  background: transparent;
  border-color: transparent;
  opacity: 0.7;
}
.stage-chart-host {
  min-width: 0;
}
.stage-svg {
  display: block;
  max-width: none;
  overflow: visible;
}
.stage-svg :deep(.stage-point:focus-visible) {
  outline: 2px solid #30485a;
  outline-offset: 3px;
}
.stage-point-detail {
  min-height: 36px;
  display: flex;
  align-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px 12px;
  font-size: 11px;
  color: var(--muted);
  border-top: 1px solid #e5e9ec;
  padding: 6px 0;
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
