<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import type { DomainRow, Encounter, QuestionSort, QuestionStats } from '../types/analytics';

// Categorical rows and SVG cell joins follow the D3 "The impact of vaccines"
// example. Here each row is an independently ordered list of questions, with
// participant counts determining cell width instead of a calendar-year scale.
// https://observablehq.com/@d3/the-impact-of-vaccines
const props = defineProps<{
  rows: DomainRow[];
  activeDomainId: string | null;
  selectedProblemId: number | null;
  selectedStudentId: number | null;
  studentEncounters: ReadonlyMap<number, Encounter>;
  sort: QuestionSort;
  minStudents: number;
  search: string;
  widthFactor: number;
}>();
const emit = defineEmits<{
  select: [question: QuestionStats];
  domainSelect: [domainId: string];
  clearStudent: [];
}>();

interface Cell {
  question: QuestionStats;
  domainId: string;
  x: number;
  width: number;
  index: number;
  rowIndex: number;
}
interface LayoutRow {
  domain: DomainRow;
  cells: Cell[];
  width: number;
}

const ROW_HEIGHT = 32;
const CELL_HEIGHT = 26;
const CELL_GAP = 0.7;
const svgElement = ref<SVGSVGElement | null>(null);
const legendElement = ref<SVGSVGElement | null>(null);
const scrollElement = ref<HTMLDivElement | null>(null);
const viewportWidth = ref(600);
const focusedByDomain = new Map<string, number>();
const tooltip = ref<{ cell: Cell; x: number; y: number } | null>(null);
const number = new Intl.NumberFormat('zh-CN');
const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;
const color = d3.scaleSequential(d3.interpolateReds).domain([0, 1]).clamp(true);
const studentColors = { correct: '#16804a', incorrect: '#626d78' };
const unobservedColor = '#e1e4e8';
let resizeObserver: ResizeObserver | undefined;

const layout = computed<LayoutRow[]>(() => {
  const query = props.search.trim().replace(/^#/, '');
  const factor = Math.max(0, Number.isFinite(props.widthFactor) ? props.widthFactor : 1);
  return props.rows.map((domain, rowIndex) => {
    const questions = domain.questions
      .filter(
        (q) =>
          q.studentCount >= props.minStudents && (!query || String(q.problemId).includes(query)),
      )
      .slice()
      .sort((a, b) => {
        if (props.sort === 'students')
          return b.studentCount - a.studentCount || a.problemId - b.problemId;
        if (props.sort === 'id') return a.problemId - b.problemId;
        return (
          b.errorRate - a.errorRate || b.studentCount - a.studentCount || a.problemId - b.problemId
        );
      });
    let x = 2;
    const cells = questions.map((question, index): Cell => {
      const width = Math.max(2, question.studentCount * factor);
      const cell = { question, domainId: domain.id, x, width, index, rowIndex };
      x += width + CELL_GAP;
      return cell;
    });
    return { domain, cells, width: x + 2 };
  });
});
const totalCells = computed(() => d3.sum(layout.value, (row) => row.cells.length));
const uniqueQuestions = computed(
  () =>
    new Set(layout.value.flatMap((row) => row.cells.map((cell) => cell.question.problemId))).size,
);
const chartWidth = computed(() =>
  // The SVG has no viewBox: one SVG unit is one CSS pixel. Round only the
  // outer extent, never the cells, so resizing cannot scale a 2px cell down.
  Math.ceil(Math.max(viewportWidth.value, d3.max(layout.value, (row) => row.width) ?? 0)),
);
const chartHeight = computed(() => Math.max(ROW_HEIGHT, props.rows.length * ROW_HEIGHT));
const sortDescription = computed(
  () => ({ error: '错误率从高到低', students: '答题人数从多到少', id: '题号从小到大' })[props.sort],
);

function studentResult(problemId: number): 'correct' | 'incorrect' | 'unobserved' | null {
  if (props.selectedStudentId === null) return null;
  const encounter = props.studentEncounters.get(problemId);
  return encounter ? (encounter.correct === 1 ? 'correct' : 'incorrect') : 'unobserved';
}

function studentResultDescription(problemId: number): string {
  const encounter = props.studentEncounters.get(problemId);
  if (!encounter) return '当前范围无作答记录（灰底、无框）';
  if (encounter.correct === 1) return '首答正确（绿实线框）';
  const action = ['先答错', '先求提示', '先求分步'][encounter.action];
  return `未独立首答正确 · ${action}（灰虚线框）`;
}

function cellDescription(cell: Cell): string {
  const q = cell.question;
  const student =
    props.selectedStudentId === null
      ? ''
      : `学生 ${props.selectedStudentId}：${studentResultDescription(q.problemId)}。`;
  return `题目 ${q.problemId}，${q.studentCount} 人作答，${q.correctCount} 人首答正确，${q.errorCount} 人未独立首答正确，正确率 ${percent(q.accuracy)}。${student}按 Enter 查看班级分布。`;
}

function showTooltip(event: MouseEvent | FocusEvent, cell: Cell) {
  const bounds = (event.currentTarget as SVGRectElement).getBoundingClientRect();
  const pointerX = 'clientX' in event ? event.clientX : bounds.left;
  const pointerY = 'clientY' in event ? event.clientY : bounds.bottom;
  tooltip.value = {
    cell,
    x: Math.max(8, Math.min(window.innerWidth - 316, pointerX + 14)),
    y: Math.max(
      8,
      Math.min(window.innerHeight - (props.selectedStudentId === null ? 252 : 310), pointerY + 14),
    ),
  };
}

function hideTooltip() {
  tooltip.value = null;
}

function activate(cell: Cell) {
  focusedByDomain.set(cell.domainId, cell.question.problemId);
  focusCell(cell);
  emit('select', cell.question);
}

function focusCell(cell: Cell) {
  focusedByDomain.set(cell.domainId, cell.question.problemId);
  const group = d3.select(svgElement.value).selectAll<SVGRectElement, Cell>('rect.question-cell');
  group.attr('tabindex', (d) =>
    focusedByDomain.get(d.domainId) === d.question.problemId ? 0 : -1,
  );
  const target = group
    .filter((d) => d.domainId === cell.domainId && d.question.problemId === cell.question.problemId)
    .node();
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function handleKey(event: KeyboardEvent, cell: Cell) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    activate(cell);
    return;
  }
  if (event.key === 'Escape') {
    tooltip.value = null;
    return;
  }
  const cells = layout.value[cell.rowIndex]?.cells ?? [];
  let target: Cell | undefined;
  if (event.key === 'ArrowLeft') target = cells[Math.max(0, cell.index - 1)];
  if (event.key === 'ArrowRight') target = cells[Math.min(cells.length - 1, cell.index + 1)];
  if (event.key === 'Home') target = cells[0];
  if (event.key === 'End') target = cells[cells.length - 1];
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    const direction = event.key === 'ArrowUp' ? -1 : 1;
    for (let i = cell.rowIndex + direction; i >= 0 && i < layout.value.length; i += direction) {
      const adjacent = layout.value[i]?.cells;
      if (adjacent?.length) {
        target = adjacent[Math.min(cell.index, adjacent.length - 1)];
        break;
      }
    }
  }
  if (target) {
    event.preventDefault();
    focusCell(target);
  }
}

function drawLegend() {
  if (!legendElement.value) return;
  const svg = d3.select(legendElement.value);
  const scale = d3.scaleLinear().domain([0, 1]).range([4, 196]);
  svg
    .selectAll<SVGRectElement, number>('rect')
    .data(d3.range(96))
    .join('rect')
    .attr('x', (d) => scale(d / 96))
    .attr('y', 1)
    .attr('width', 2.1)
    .attr('height', 8)
    .attr('fill', (d) => color(d / 95));
  svg
    .selectAll<SVGGElement, null>('g.legend-axis')
    .data([null])
    .join('g')
    .attr('class', 'legend-axis')
    .attr('transform', 'translate(0,9)')
    .call(
      d3
        .axisBottom(scale)
        .tickValues([0, 0.25, 0.5, 0.75, 1])
        .tickFormat((value) => `${Number(value) * 100}%`)
        .tickSize(3),
    )
    .call((g) => g.select('.domain').remove());
}

function updateSelection() {
  if (!svgElement.value) return;
  d3.select(svgElement.value)
    .selectAll<SVGRectElement, Cell>('rect.question-cell')
    .attr('stroke', (cell) =>
      cell.question.problemId === props.selectedProblemId ? '#111827' : '#dacbc7',
    )
    .attr('stroke-width', (cell) =>
      cell.question.problemId === props.selectedProblemId ? 1.8 : 0.25,
    )
    .attr('aria-pressed', (cell) => String(cell.question.problemId === props.selectedProblemId));
  // Caps sit outside the cell fill so the selected question remains identifiable
  // when a student's result outline occupies the same perimeter.
  d3.select(svgElement.value)
    .selectAll<SVGGElement, LayoutRow>('g.domain-row')
    .each(function (row) {
      d3.select(this)
        .selectAll<SVGPathElement, Cell>('path.question-selection-caps')
        .data(row.cells.filter((cell) => cell.question.problemId === props.selectedProblemId))
        .join('path')
        .attr('class', 'question-selection-caps')
        .attr('d', (cell) => `M${cell.x},1h${cell.width}M${cell.x},31h${cell.width}`)
        .attr('fill', 'none')
        .attr('stroke', '#111827')
        .attr('stroke-width', 1.5)
        .attr('pointer-events', 'none')
        .attr('aria-hidden', 'true');
    });
}

function updateStudentMarks() {
  if (!svgElement.value) return;
  const svg = d3.select(svgElement.value);
  const cells = svg.selectAll<SVGRectElement, Cell>('rect.question-cell');
  cells
    .attr('data-student-result', (cell) => studentResult(cell.question.problemId))
    .attr('fill', (cell) =>
      studentResult(cell.question.problemId) === 'unobserved'
        ? unobservedColor
        : color(cell.question.errorRate),
    )
    .attr('aria-label', cellDescription);
  cells.select<SVGTitleElement>('title').text(cellDescription);
  svg.selectAll<SVGGElement, LayoutRow>('g.domain-row').each(function (row) {
    d3.select(this)
      .selectAll<SVGRectElement, Cell>('rect.student-result-outline')
      .data(
        props.selectedStudentId === null
          ? []
          : row.cells.filter((cell) => props.studentEncounters.has(cell.question.problemId)),
        (cell) => cell.question.problemId,
      )
      .join('rect')
      .attr('class', 'student-result-outline')
      .raise()
      .attr('data-problem-id', (cell) => cell.question.problemId)
      .attr('data-domain-id', (cell) => cell.domainId)
      .attr('data-result', (cell) => studentResult(cell.question.problemId))
      .attr('x', (cell) => cell.x)
      .attr('y', 3)
      .attr('width', (cell) => cell.width)
      .attr('height', CELL_HEIGHT)
      .attr('fill', 'none')
      .attr('stroke', (cell) =>
        studentResult(cell.question.problemId) === 'correct'
          ? studentColors.correct
          : studentColors.incorrect,
      )
      .attr('stroke-width', 1.2)
      .attr('stroke-dasharray', (cell) =>
        studentResult(cell.question.problemId) === 'correct' ? null : '3 2',
      )
      .attr('pointer-events', 'none')
      .attr('aria-hidden', 'true');
  });
}

function draw() {
  if (!svgElement.value) return;
  tooltip.value = null;
  const svg = d3
    .select(svgElement.value)
    .attr('width', chartWidth.value)
    .attr('height', chartHeight.value);
  const y = d3
    .scaleBand<string>()
    .domain(layout.value.map((row) => row.domain.id))
    .range([0, chartHeight.value]);
  const rows = svg
    .selectAll<SVGGElement, LayoutRow>('g.domain-row')
    .data(layout.value, (row) => row.domain.id)
    .join('g')
    .attr('class', 'domain-row')
    .attr('transform', (row) => `translate(0,${y(row.domain.id) ?? 0})`);

  rows.each(function (row) {
    const group = d3.select(this);
    if (!row.cells.some((cell) => cell.question.problemId === focusedByDomain.get(row.domain.id))) {
      const first = row.cells[0];
      if (first) focusedByDomain.set(row.domain.id, first.question.problemId);
    }
    group
      .selectAll<SVGLineElement, null>('line.row-baseline')
      .data([null])
      .join('line')
      .attr('class', 'row-baseline')
      .attr('x1', 0)
      .attr('x2', chartWidth.value)
      .attr('y1', ROW_HEIGHT - 0.5)
      .attr('y2', ROW_HEIGHT - 0.5)
      .attr('stroke', '#e9e6e3');
    const cells = group
      .selectAll<SVGRectElement, Cell>('rect.question-cell')
      .data(row.cells, (cell) => cell.question.problemId)
      .join('rect')
      .attr('class', 'question-cell')
      .attr('data-testid', 'question-cell')
      .attr('data-problem-id', (cell) => cell.question.problemId)
      .attr('data-domain-id', (cell) => cell.domainId)
      .attr('x', (cell) => cell.x)
      .attr('y', 3)
      .attr('width', (cell) => cell.width)
      .attr('height', CELL_HEIGHT)
      .attr('fill', (cell) => color(cell.question.errorRate))
      .attr('role', 'button')
      .attr('tabindex', (cell) =>
        focusedByDomain.get(cell.domainId) === cell.question.problemId ? 0 : -1,
      )
      .attr('aria-label', cellDescription)
      .style('cursor', 'pointer')
      .on('click.heatmap', (_event: MouseEvent, cell) => activate(cell))
      .on('pointermove.heatmap', (event: MouseEvent, cell) => showTooltip(event, cell))
      .on('pointerleave.heatmap', () => {
        tooltip.value = null;
      })
      .on('focus.heatmap', (event: FocusEvent, cell) => showTooltip(event, cell))
      .on('blur.heatmap', () => {
        tooltip.value = null;
      })
      .on('keydown.heatmap', (event: KeyboardEvent, cell) => handleKey(event, cell));
    cells
      .selectAll<SVGTitleElement, Cell>('title')
      .data((cell) => [cell])
      .join('title')
      .text(cellDescription);
    group
      .selectAll<SVGTextElement, string>('text.empty-row')
      .data(row.cells.length ? [] : ['当前筛选下无题目'])
      .join('text')
      .attr('class', 'empty-row')
      .attr('x', 8)
      .attr('y', 20)
      .attr('fill', '#76716c')
      .attr('font-size', 11)
      .text((label) => label);
  });
  updateSelection();
  updateStudentMarks();
}

watch([layout, viewportWidth], () => {
  void nextTick(draw);
});
watch(() => props.selectedProblemId, updateSelection);
watch([() => props.selectedStudentId, () => props.studentEncounters], updateStudentMarks);
watch(
  scrollElement,
  (element) => {
    resizeObserver?.disconnect();
    if (!element) return;
    resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && Math.abs(viewportWidth.value - width) > 0.5) viewportWidth.value = width;
    });
    resizeObserver.observe(element);
    viewportWidth.value = element.clientWidth || 600;
  },
  { flush: 'post' },
);
onMounted(() => {
  drawLegend();
  draw();
  window.addEventListener('resize', hideTooltip);
  window.addEventListener('scroll', hideTooltip, true);
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  window.removeEventListener('resize', hideTooltip);
  window.removeEventListener('scroll', hideTooltip, true);
  if (svgElement.value) d3.select(svgElement.value).selectAll('*').on('.heatmap', null);
});
</script>

<template>
  <div class="question-heatmap" data-testid="question-heatmap">
    <div class="heatmap-key">
      <div class="color-key">
        <span>红色 · 群体错误率</span
        ><svg
          ref="legendElement"
          width="205"
          height="28"
          aria-label="错误率从 0% 到 100%，越红越高"
        />
      </div>
      <span class="width-key"
        >宽度 · 答题人数 <span class="width-samples" aria-hidden="true"><i /><i /><i /></span> 最小
        2 px</span
      >
      <span class="selection-key"><i aria-hidden="true" /> 当前选题</span>
      <div
        v-if="selectedStudentId !== null"
        class="student-key"
        data-testid="student-heatmap-key"
        aria-live="polite"
      >
        <strong>学生 {{ selectedStudentId }}</strong>
        <span><i class="student-correct" aria-hidden="true" />绿实线 · 首答正确</span>
        <span><i class="student-incorrect" aria-hidden="true" />灰虚线 · 未独立首答正确</span>
        <span><i class="student-unobserved" aria-hidden="true" />灰底无框 · 无作答记录</span>
        <button type="button" class="button-quiet" @click="emit('clearStudent')">
          清除学生标记
        </button>
      </div>
    </div>
    <div class="heatmap-axis-note">
      题目 → 每行按{{
        sortDescription
      }}独立排列，纵向位置不代表同题。点题比较各班有多少人先答错、多少人先求助。
    </div>
    <div v-if="rows.length" class="heatmap-grid">
      <div class="domain-labels" aria-label="领域">
        <button
          v-for="row in layout"
          :key="row.domain.id"
          type="button"
          class="domain-label"
          :aria-pressed="row.domain.id === activeDomainId"
          :title="`${row.domain.description} 当前显示 ${row.cells.length} 题；${row.domain.studentCount} 名学生。`"
          @click="emit('domainSelect', row.domain.id)"
        >
          <span>{{ row.domain.label }}</span><small>{{ number.format(row.cells.length) }} 题</small>
        </button>
      </div>
      <div
        ref="scrollElement"
        class="heatmap-scroll"
        aria-label="题目热力图，可横向滚动"
        @scroll="tooltip = null"
      >
        <svg
          ref="svgElement"
          class="heatmap-svg"
          role="group"
          aria-label="领域与题目热力图。每行一个 Tab 焦点，左右键移动，Enter 选择题目。"
        />
      </div>
    </div>
    <p v-else class="heatmap-empty">没有可显示的领域，请选择班级或调整筛选。</p>
    <div class="heatmap-status" aria-live="polite">
      <span
        >{{ number.format(uniqueQuestions) }} 道题 · {{ number.format(totalCells) }} 个方格<span
          v-if="totalCells > uniqueQuestions"
          >（跨领域题重复呈现）</span
        ></span
      >
      <span v-if="totalCells === 0">当前筛选没有匹配题目。</span>
      <span v-else>每题每名学生取首次记录 · 错误含先求提示或分步</span>
    </div>
    <Teleport to="body">
      <div
        v-if="tooltip"
        class="heatmap-tooltip"
        role="tooltip"
        :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
      >
        <strong>题目 {{ tooltip.cell.question.problemId }}</strong>
        <div v-if="selectedStudentId !== null" class="tooltip-student">
          <b>学生 {{ selectedStudentId }}</b>
          <span>{{ studentResultDescription(tooltip.cell.question.problemId) }}</span>
        </div>
        <dl>
          <div>
            <dt>答题人数</dt>
            <dd>{{ number.format(tooltip.cell.question.studentCount) }}</dd>
          </div>
          <div>
            <dt>正确率</dt>
            <dd>{{ percent(tooltip.cell.question.accuracy) }}</dd>
          </div>
          <div>
            <dt>首答正确 / 未正确</dt>
            <dd>
              {{ tooltip.cell.question.correctCount }} / {{ tooltip.cell.question.errorCount }}
            </dd>
          </div>
          <div>
            <dt>先作答且答错</dt>
            <dd>{{ tooltip.cell.question.firstWrongCount }} 人</dd>
          </div>
          <div>
            <dt>首先求提示或分步</dt>
            <dd>{{ tooltip.cell.question.helpFirstCount }} 人</dd>
          </div>
          <div>
            <dt>参与班级</dt>
            <dd>{{ tooltip.cell.question.classes.filter((item) => item.total > 0).length }} 个</dd>
          </div>
        </dl>
        <p>技能 ID：{{ tooltip.cell.question.skillIds.join('、') || '未标注' }}</p>
        <small>点击查看这些学生所在的班级</small>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.question-heatmap {
  min-width: 0;
  color: var(--ink, #252525);
}
.heatmap-key {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 24px;
  padding: 2px 0 5px;
  font-size: 11px;
  color: var(--muted, #686461);
}
.color-key {
  display: flex;
  align-items: center;
  gap: 8px;
}
.color-key > span {
  padding-bottom: 8px;
}
.color-key svg {
  flex: 0 0 205px;
  overflow: visible;
}
.width-key,
.selection-key {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding-bottom: 7px;
  white-space: nowrap;
}
.width-samples {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 11px;
}
.width-samples i {
  display: inline-block;
  width: 2px;
  height: 10px;
  background: #c3bbb6;
}
.width-samples i:nth-child(2) {
  width: 7px;
}
.width-samples i:nth-child(3) {
  width: 18px;
}
.selection-key i {
  display: inline-block;
  width: 12px;
  height: 11px;
  border: 1.8px solid #111827;
  background: #fee0d2;
}
.student-key {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-left: auto;
  padding-bottom: 7px;
}
.student-key strong {
  color: var(--ink, #252525);
}
.student-key > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.student-key i {
  display: inline-block;
  width: 13px;
  height: 12px;
  background: #fee0d2;
}
.student-key .student-correct {
  border: 1.5px solid #16804a;
}
.student-key .student-incorrect {
  border: 1.5px dashed #626d78;
}
.student-key .student-unobserved {
  background: #e1e4e8;
}
.student-key button {
  font-size: 11px;
}
.heatmap-axis-note {
  color: var(--muted, #686461);
  font-size: 11px;
  padding: 0 0 7px;
  line-height: 1.5;
}
.heatmap-grid {
  display: grid;
  grid-template-columns: 142px minmax(0, 1fr);
  border-top: 1px solid var(--line, #dedad5);
}
.domain-labels {
  position: relative;
  z-index: 1;
  background: white;
  border-right: 1px solid var(--line, #dedad5);
}
.domain-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 32px;
  min-height: 32px;
  margin: 0;
  padding: 0 9px 0 0;
  border: 0;
  border-bottom: 1px solid #e9e6e3;
  border-radius: 0;
  color: var(--ink, #252525);
  background: none;
  box-shadow: none;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}
.domain-label small {
  font-size: 10px;
  color: var(--muted, #686461);
  font-variant-numeric: tabular-nums;
}
.domain-label:not(:disabled):hover {
  background: var(--control-hover);
  border-bottom-color: #e9e6e3;
}
.domain-label[aria-pressed='true'] {
  color: var(--control-strong);
  background: var(--control-active);
  box-shadow: inset 3px 0 var(--control-strong);
}
.domain-label:focus-visible {
  outline: 2px solid #9f302b;
  outline-offset: -2px;
}
.heatmap-scroll {
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  scrollbar-color: #b7ada6 #f4f1ed;
}
.heatmap-svg {
  display: block;
  max-width: none !important;
  width: auto;
  flex-shrink: 0;
  overflow: visible;
}
.heatmap-svg :deep(.question-cell) {
  vector-effect: non-scaling-stroke;
}
.heatmap-svg :deep(.question-cell:focus-visible) {
  outline: none;
  stroke: #17242a;
  stroke-width: 2px;
}
.heatmap-svg :deep(.question-cell:hover) {
  stroke: #17242a;
  stroke-width: 1.5px;
}
.heatmap-status {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 16px;
  padding-top: 7px;
  color: var(--muted, #686461);
  font-size: 10px;
  line-height: 1.5;
}
.heatmap-empty {
  color: var(--muted, #686461);
  padding: 32px 0;
  text-align: center;
}
.heatmap-tooltip {
  position: fixed;
  z-index: 200;
  box-sizing: border-box;
  width: 300px;
  max-width: calc(100vw - 16px);
  padding: 12px 14px;
  background: #fffdfa;
  border: 1px solid #c7bdb5;
  box-shadow: 0 4px 18px #2b21151a;
  color: #292522;
  font:
    12px/1.4 system-ui,
    sans-serif;
  pointer-events: none;
}
.heatmap-tooltip strong {
  display: block;
  font-size: 13px;
  margin-bottom: 7px;
}
.tooltip-student {
  display: grid;
  gap: 3px;
  border-bottom: 1px solid #e9e6e3;
  padding-bottom: 7px;
  margin-bottom: 7px;
}
.heatmap-tooltip dl {
  margin: 0;
}
.heatmap-tooltip dl > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin: 3px 0;
}
.heatmap-tooltip dt {
  color: #6d635d;
}
.heatmap-tooltip dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.heatmap-tooltip p {
  margin: 8px 0 5px;
  overflow-wrap: anywhere;
}
.heatmap-tooltip small {
  font-size: 10px;
  color: #6d635d;
}
</style>
