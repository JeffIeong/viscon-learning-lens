<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import * as d3 from 'd3';
import {
  buildStudentHorizon,
  horizonBandHeight,
  HORIZON_BAND_COUNT,
  HORIZON_BAND_WIDTH,
} from '../data/studentHorizon';
import type {
  DomainDefinition,
  DomainScore,
  HorizonMetric,
  StudentHorizonCell,
  StudentStageResult,
} from '../types/analytics';

// Independent D3 implementation of the folded-area design illustrated at:
// https://observablehq.com/@d3/horizon-chart/2
// https://observablehq.com/@d3/horizon-chart-ii
// https://observablehq.com/@d3/realtime-horizon-chart

const props = defineProps<{
  result: StudentStageResult;
  domains: DomainDefinition[];
  stageCount: number;
}>();
const emit = defineEmits<{ 'update:stageCount': [value: number] }>();
const host = ref<HTMLDivElement | null>(null);
const svgElement = ref<SVGSVGElement | null>(null);
const width = ref(528);
const metric = ref<HorizonMetric>('change');
const hoveredKey = ref<string | null>(null);
const selectedKey = ref<string | null>(null);
const uid = `student-horizon-${useId()}`;
const rowHeight = 20;
const rowGap = 5;
const top = 26;
const left = 98;
const positiveColors = ['#d0ead8', '#8fcca6', '#409d6b', '#14603d'];
const negativeColors = ['#f4d2ce', '#e9a099', '#cf635b', '#9d2e2a'];
const accuracyColors = ['#d9e8f4', '#a2c7e3', '#5798c4', '#1f5b8f'];
const bands = d3.range(HORIZON_BAND_COUNT);
const rows = computed(() => buildStudentHorizon(props.result, props.domains, metric.value));
const cells = computed(() => rows.value.flatMap((row) => row.cells));
const activeCell = computed(
  () => cells.value.find((cell) => cell.key === (hoveredKey.value ?? selectedKey.value)) ?? null,
);
const activeDomain = computed(
  () => props.domains.find((domain) => domain.id === activeCell.value?.domainId)?.label ?? '',
);
const chartHeight = computed(() => top + props.domains.length * (rowHeight + rowGap) + 1);
const currentPositiveColors = computed(() =>
  metric.value === 'change' ? positiveColors : accuracyColors,
);
let observer: ResizeObserver | undefined;
let frame = 0;

interface AreaVertex {
  x: number;
  cell: StudentHorizonCell;
}
interface HorizonLayer {
  sign: 'positive' | 'negative';
  band: number;
}
function scoreText(score: DomainScore | null): string {
  return score?.accuracy != null
    ? `${score.correct}/${score.total} 题 · ${(score.accuracy * 100).toFixed(1)}%`
    : '无作答记录';
}
function valueText(cell: StudentHorizonCell): string {
  if (cell.status === 'no-record') return '本阶段无作答记录';
  if (cell.status === 'baseline') return '首个阶段仅作基线';
  if (cell.status === 'no-previous') return '上一阶段无记录，不能计算变化';
  if (cell.value === null) return '暂无数值';
  if (metric.value === 'accuracy') return `正确率 ${cell.value.toFixed(1)}%`;
  if (Math.abs(cell.value) < 1e-7) return '较上一阶段持平（0.0 个百分点）';
  return `较上一阶段${cell.value > 0 ? '提升 +' : '下降 '}${cell.value.toFixed(1)} 个百分点`;
}
function cellDescription(cell: StudentHorizonCell): string {
  const name = props.domains.find((domain) => domain.id === cell.domainId)?.label ?? cell.domainId;
  const previous =
    metric.value === 'change' && cell.stage.index > 0
      ? `；上一阶段 ${scoreText(cell.previousScore)}`
      : '';
  return `${name}，阶段 ${cell.stage.index + 1}，第 ${cell.stage.startOrdinal}–${cell.stage.endOrdinal} 题；本阶段 ${scoreText(cell.score)}${previous}；${valueText(cell)}。`;
}
function selectCell(cell: StudentHorizonCell) {
  selectedKey.value = selectedKey.value === cell.key ? null : cell.key;
}
function updateSelection() {
  if (!svgElement.value) return;
  d3.select(svgElement.value)
    .selectAll<SVGRectElement, StudentHorizonCell>('rect.horizon-cell')
    .attr('aria-pressed', (cell) => String(cell.key === selectedKey.value))
    .attr('stroke', (cell) => (cell.key === activeCell.value?.key ? '#30485a' : 'transparent'))
    .attr('stroke-width', (cell) => (cell.key === activeCell.value?.key ? 1.5 : 0));
}
function moveFocus(cell: StudentHorizonCell, rowOffset: number, stageOffset: number) {
  if (!svgElement.value) return;
  const rowIndex = props.domains.findIndex((domain) => domain.id === cell.domainId);
  const targetDomain = props.domains[rowIndex + rowOffset];
  if (!targetDomain) return;
  d3.select(svgElement.value)
    .selectAll<SVGRectElement, StudentHorizonCell>('rect.horizon-cell')
    .filter(
      (item) =>
        item.domainId === targetDomain.id && item.stage.index === cell.stage.index + stageOffset,
    )
    .node()
    ?.focus();
}
function draw() {
  if (!svgElement.value || !props.result.stages.length) return;
  const chartWidth = Math.max(320, width.value);
  const right = chartWidth - 6;
  const plotWidth = right - left;
  const binWidth = plotWidth / props.result.stages.length;
  const x = d3.scaleLinear().domain([0, props.result.stages.length]).range([left, right]);
  const svg = d3
    .select(svgElement.value)
    .attr('width', chartWidth)
    .attr('height', chartHeight.value);
  const defs = svg.selectAll<SVGDefsElement, null>('defs').data([null]).join('defs');
  const hatch = defs
    .selectAll<SVGPatternElement, null>('pattern')
    .data([null])
    .join('pattern')
    .attr('id', `${uid}-missing`)
    .attr('patternUnits', 'userSpaceOnUse')
    .attr('width', 5)
    .attr('height', 5);
  hatch
    .selectAll<SVGRectElement, null>('rect')
    .data([null])
    .join('rect')
    .attr('width', 5)
    .attr('height', 5)
    .attr('fill', '#f5f6f7');
  hatch
    .selectAll<SVGPathElement, null>('path')
    .data([null])
    .join('path')
    .attr('d', 'M-1,1L1,-1M0,5L5,0M4,6L6,4')
    .attr('stroke', '#d9dfe4')
    .attr('stroke-width', 1);
  defs
    .selectAll<SVGClipPathElement, DomainDefinition>('clipPath')
    .data(props.domains, (domain) => domain.id)
    .join('clipPath')
    .attr('id', (domain) => `${uid}-${domain.id}`)
    .selectAll<SVGRectElement, DomainDefinition>('rect')
    .data((domain) => [domain])
    .join('rect')
    .attr('x', left)
    .attr('width', plotWidth)
    .attr('height', rowHeight);

  svg
    .selectAll<SVGGElement, null>('g.stage-axis')
    .data([null])
    .join('g')
    .attr('class', 'stage-axis')
    .attr('data-testid', 'horizon-stage-axis')
    .attr('transform', 'translate(0,19)')
    .call(
      d3
        .axisTop(x)
        .tickValues(props.result.stages.map((stage) => stage.index + 0.5))
        .tickFormat((value) => `阶段 ${Math.floor(Number(value)) + 1}`)
        .tickSize(0)
        .tickPadding(5),
    )
    .call((g) => g.select('.domain').remove())
    .call((g) => g.selectAll('text').attr('font-size', 10).attr('fill', '#66717a'));
  svg
    .selectAll<SVGTextElement, null>('text.domain-heading')
    .data([null])
    .join('text')
    .attr('class', 'domain-heading')
    .attr('x', 0)
    .attr('y', 14)
    .attr('font-size', 10)
    .attr('fill', '#66717a')
    .text('领域 / 练习进程 →');
  const rowGroups = svg
    .selectAll<SVGGElement, (typeof rows.value)[number]>('g.horizon-row')
    .data(rows.value, (row) => row.domain.id)
    .join('g')
    .attr('class', 'horizon-row')
    .attr('data-testid', 'horizon-row')
    .attr('data-domain-id', (row) => row.domain.id)
    .attr('data-min', metric.value === 'change' ? -100 : 0)
    .attr('data-max', 100)
    .attr('data-band-width', HORIZON_BAND_WIDTH)
    .attr('role', 'group')
    .attr(
      'aria-label',
      (row) =>
        `${row.domain.label}：${metric.value === 'change' ? '相邻阶段正确率变化' : '阶段正确率'}`,
    )
    .attr('transform', (_row, index) => `translate(0,${top + index * (rowHeight + rowGap)})`);
  rowGroups.each(function (row) {
    const group = d3.select(this);
    const noRecords = row.cells.every((cell) => cell.score.accuracy === null);
    group
      .selectAll<SVGTextElement, null>('text.domain-label')
      .data([null])
      .join('text')
      .attr('class', 'domain-label')
      .attr('x', 0)
      .attr('y', rowHeight / 2)
      .attr('dominant-baseline', 'middle')
      .attr('font-size', 11)
      .attr('fill', noRecords ? '#7c858e' : '#30485a')
      .text(row.domain.label);
    group
      .selectAll<SVGGElement, null>('g.backgrounds')
      .data([null])
      .join('g')
      .attr('class', 'backgrounds')
      .attr('pointer-events', 'none')
      .selectAll<SVGRectElement, StudentHorizonCell>('rect')
      .data(row.cells, (cell) => cell.key)
      .join('rect')
      .attr('x', (cell) => x(cell.stage.index))
      .attr('width', binWidth)
      .attr('height', rowHeight)
      .attr('fill', (cell) =>
        cell.status === 'observed'
          ? '#fff'
          : cell.status === 'baseline'
            ? '#eceff2'
            : `url(#${uid}-missing)`,
      );
    const vertices = row.cells.flatMap((cell) => [
      { x: x(cell.stage.index), cell },
      { x: x(cell.stage.index + 1), cell },
    ]);
    const layers: HorizonLayer[] = (
      metric.value === 'change' ? (['positive', 'negative'] as const) : (['positive'] as const)
    ).flatMap((sign) => bands.map((band) => ({ sign, band })));
    // Fold equal-height bands into one strip. Clamping each band is equivalent
    // to shifting and clipping repeated area paths; signs use separate paths.
    group
      .selectAll<SVGGElement, null>('g.layers')
      .data([null])
      .join('g')
      .attr('class', 'layers')
      .attr('clip-path', `url(#${uid}-${row.domain.id})`)
      .attr('pointer-events', 'none')
      .selectAll<SVGPathElement, HorizonLayer>('path')
      .data(layers, (layer) => `${layer.sign}:${layer.band}`)
      .join('path')
      .attr('data-testid', 'horizon-layer')
      .attr('data-domain-id', row.domain.id)
      .attr('data-sign', (layer) => layer.sign)
      .attr('data-band-index', (layer) => layer.band)
      .attr('data-band-min', (layer) => layer.band * HORIZON_BAND_WIDTH)
      .attr('data-band-max', (layer) => (layer.band + 1) * HORIZON_BAND_WIDTH)
      .attr('fill', (layer) =>
        layer.sign === 'negative'
          ? negativeColors[layer.band]!
          : currentPositiveColors.value[layer.band]!,
      )
      .attr('d', (layer) =>
        d3
          .area<AreaVertex>()
          .defined(
            ({ cell }) =>
              cell.status === 'observed' &&
              cell.value !== null &&
              (layer.sign === 'positive' ? cell.value > 0 : cell.value < 0),
          )
          .x((vertex) => vertex.x)
          .y0(rowHeight)
          .y1(({ cell }) => rowHeight * (1 - horizonBandHeight(cell.value ?? 0, layer.band)))
          .curve(d3.curveStepAfter)(vertices),
      );
    group
      .selectAll<SVGGElement, null>('g.zero-values')
      .data([null])
      .join('g')
      .attr('class', 'zero-values')
      .attr('pointer-events', 'none')
      .selectAll<SVGLineElement, StudentHorizonCell>('line')
      .data(
        row.cells.filter((cell) => cell.status === 'observed' && cell.value === 0),
        (cell) => cell.key,
      )
      .join('line')
      .attr('data-testid', 'horizon-zero')
      .attr('data-stage-index', (cell) => cell.stage.index)
      .attr('x1', (cell) => x(cell.stage.index) + 1)
      .attr('x2', (cell) => x(cell.stage.index + 1) - 1)
      .attr('y1', rowHeight - 0.5)
      .attr('y2', rowHeight - 0.5)
      .attr('stroke', '#87929c')
      .attr('stroke-width', 1);
    group
      .selectAll<SVGGElement, null>('g.cell-labels')
      .data([null])
      .join('g')
      .attr('class', 'cell-labels')
      .attr('pointer-events', 'none')
      .selectAll<SVGTextElement, StudentHorizonCell>('text')
      .data(
        noRecords
          ? []
          : row.cells.filter((cell) => cell.status === 'baseline' || cell.status === 'no-previous'),
        (cell) => cell.key,
      )
      .join('text')
      .attr('x', (cell) => x(cell.stage.index + 0.5))
      .attr('y', rowHeight / 2)
      .attr('dominant-baseline', 'middle')
      .attr('text-anchor', 'middle')
      .attr('font-size', 9)
      .attr('fill', '#7c858e')
      .text((cell) => (cell.status === 'baseline' ? '基线' : '无前值'));
    group
      .selectAll<SVGTextElement, null>('text.empty-domain')
      .data(noRecords ? [null] : [])
      .join('text')
      .attr('class', 'empty-domain')
      .attr('x', (left + right) / 2)
      .attr('y', rowHeight / 2)
      .attr('dominant-baseline', 'middle')
      .attr('text-anchor', 'middle')
      .attr('font-size', 10)
      .attr('fill', '#7c858e')
      .attr('pointer-events', 'none')
      .text('无作答记录');
    group
      .selectAll<SVGGElement, null>('g.boundaries')
      .data([null])
      .join('g')
      .attr('class', 'boundaries')
      .attr('pointer-events', 'none')
      .selectAll<SVGLineElement, number>('line')
      .data(d3.range(props.result.stages.length + 1))
      .join('line')
      .attr('x1', x)
      .attr('x2', x)
      .attr('y1', 0)
      .attr('y2', rowHeight)
      .attr('stroke', '#e1e5e9')
      .attr('stroke-width', 0.6);
    const hits = group
      .selectAll<SVGGElement, null>('g.hits')
      .data([null])
      .join('g')
      .attr('class', 'hits')
      .selectAll<SVGRectElement, StudentHorizonCell>('rect.horizon-cell')
      .data(row.cells, (cell) => cell.key)
      .join('rect')
      .attr('class', 'horizon-cell')
      .attr('data-testid', 'horizon-cell')
      .attr('data-domain-id', row.domain.id)
      .attr('data-stage-index', (cell) => cell.stage.index)
      .attr('data-total', (cell) => cell.score.total)
      .attr('data-correct', (cell) => cell.score.correct)
      .attr('data-accuracy', (cell) => cell.score.accuracy)
      .attr('data-value', (cell) => cell.value)
      .attr('data-status', (cell) => cell.status)
      .attr('x', (cell) => x(cell.stage.index) + 0.75)
      .attr('y', 0.75)
      .attr('width', Math.max(1, binWidth - 1.5))
      .attr('height', rowHeight - 1.5)
      .attr('fill', 'transparent')
      .attr('role', 'button')
      .attr('tabindex', 0)
      .attr('aria-label', cellDescription)
      .style('cursor', 'pointer')
      .on('pointerenter pointermove', (_event, cell) => {
        hoveredKey.value = cell.key;
      })
      .on('pointerleave', () => {
        hoveredKey.value = null;
      })
      .on('focus', (_event, cell) => {
        hoveredKey.value = cell.key;
      })
      .on('blur', () => {
        hoveredKey.value = null;
      })
      .on('click', (_event, cell) => selectCell(cell))
      .on('keydown', (event: KeyboardEvent, cell) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectCell(cell);
        } else if (event.key === 'Escape') {
          selectedKey.value = null;
          hoveredKey.value = null;
        } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault();
          moveFocus(
            cell,
            event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0,
            event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0,
          );
        }
      });
    hits
      .selectAll<SVGTitleElement, StudentHorizonCell>('title')
      .data((cell) => [cell])
      .join('title')
      .text(cellDescription);
  });
  updateSelection();
}
function scheduleDraw() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}
watch([() => props.result, () => props.domains, metric], () => {
  hoveredKey.value = null;
  selectedKey.value = null;
  void nextTick(scheduleDraw);
});
watch(width, scheduleDraw);
watch([activeCell, selectedKey], updateSelection);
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
        >指标<select v-model="metric" aria-label="阶段指标">
          <option value="change">相邻阶段变化</option>
          <option value="accuracy">阶段正确率</option>
        </select></label
      >
      <label
        >阶段<select
          :value="stageCount"
          aria-label="学习阶段数"
          :disabled="result.totalEncounters < 2"
          @change="emit('update:stageCount', Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="count in [2, 3, 4, 5, 6]" :key="count" :value="count">
            {{ count }} 段
          </option>
        </select></label
      >
    </div>
    <div
      class="horizon-legend"
      :aria-label="
        metric === 'change'
          ? '每层二十五个百分点，绿色提升，红色下降'
          : '每层百分之二十五，蓝色越深正确率越高'
      "
    >
      <div class="band-key">
        <span>{{ metric === 'change' ? '提升' : '正确率' }}</span><i
          v-for="(color, index) in currentPositiveColors"
          :key="color"
          :style="{ background: color }"
          :title="`${index * 25}–${(index + 1) * 25}${metric === 'change' ? ' 个百分点' : '%'}`"
        /><span v-if="metric === 'change'">下降</span
        ><template v-if="metric === 'change'"
          ><i
            v-for="(color, index) in negativeColors"
            :key="color"
            :style="{ background: color }"
            :title="`下降 ${index * 25}–${(index + 1) * 25} 个百分点`"
        /></template>
      </div>
      <span class="band-values"
        >每层 {{ HORIZON_BAND_WIDTH }}{{ metric === 'change' ? ' 个百分点' : '%' }} · 25 / 50 / 75 /
        100</span
      >
      <span
        >{{ metric === 'change' ? '灰底：基线 · 斜纹：缺少本期或前期记录' : '斜纹：无作答记录' }} ·
        灰线：{{ metric === 'change' ? '持平' : '0%' }}</span
      >
    </div>
    <div ref="host" class="stage-chart-host">
      <svg
        v-if="result.stages.length"
        ref="svgElement"
        class="stage-svg"
        role="group"
        :aria-label="
          metric === 'change'
            ? '学生学习阶段 Horizon 图：每行一个领域，绿色表示正确率提升，红色表示下降，变化按每层二十五个百分点折叠。'
            : '学生学习阶段 Horizon 图：每行一个领域，正确率按每层百分之二十五折叠。'
        "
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
        >阶段 {{ stage.index + 1 }}：第 {{ stage.startOrdinal }}–{{ stage.endOrdinal }} 题</span
      >
    </div>
    <div
      v-if="result.stages.length"
      class="stage-point-detail"
      data-testid="stage-point-detail"
      aria-live="polite"
    >
      <template v-if="activeCell"
        ><strong>{{ activeDomain }} · 阶段 {{ activeCell.stage.index + 1 }}</strong
        ><span>{{ valueText(activeCell) }}</span
        ><span>本阶段 {{ scoreText(activeCell.score) }}</span
        ><span v-if="metric === 'change' && activeCell.stage.index > 0"
          >上一阶段 {{ scoreText(activeCell.previousScore) }}</span
        ></template
      >
      <span v-else>悬停或聚焦色带核查变化、正确题数与作答量；方向键移动，Enter 固定详情。</span>
    </div>
    <div v-if="result.stages.length" class="stage-note">
      <span v-if="result.stages.length === 1">仅 1 道题，暂无跨阶段变化可比较。</span
      ><span v-else-if="result.stages.length < result.requestedStageCount"
        >记录不足 {{ result.requestedStageCount }} 段，显示
        {{ result.stages.length }} 个非空阶段。</span
      ><span>按作答顺序等量分段 · 含当前题 · 缺失不补零</span
      ><span>阶段是聚合区间；题目不同，变化不等同于能力或提示效果。</span>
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
  gap: 5px 12px;
  font-size: 11px;
  color: var(--muted);
}
.stage-toolbar strong {
  color: var(--control-strong);
}
.stage-toolbar label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.stage-toolbar label:first-of-type {
  margin-left: auto;
}
.stage-toolbar select {
  min-height: 26px;
  padding: 3px 5px;
}
.horizon-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px 10px;
  margin: 7px 0 2px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--muted);
}
.band-key {
  display: inline-flex;
  align-items: center;
  gap: 1px;
}
.band-key span {
  margin: 0 5px;
}
.band-key span:first-child {
  margin-left: 0;
}
.band-key i {
  display: inline-block;
  width: 15px;
  height: 9px;
}
.stage-chart-host {
  min-width: 0;
  width: 100%;
}
.stage-svg {
  display: block;
  width: 100%;
}
.stage-svg :deep(.horizon-cell:focus-visible) {
  outline: 1px solid #30485a;
  outline-offset: -2px;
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
  min-height: 47px;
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
