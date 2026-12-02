<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { axisBottom, axisLeft, format, max, scaleBand, scaleLinear, select } from 'd3';
import type { ClassStats, FirstActionGroup } from '../types/analytics';

const props = defineProps<{
  classes: ClassStats[];
  selectedClassId: number | null;
  selectedAction?: FirstActionGroup | null;
  problemId: number | null;
}>();
const emit = defineEmits<{ select: [classId: number | null, action: FirstActionGroup | null] }>();
const selectedClass = computed(() =>
  props.classes.find((row) => row.classId === props.selectedClassId),
);
const host = ref<HTMLDivElement>();
const svg = ref<SVGSVGElement>();
const mode = ref<'count' | 'rate'>('count');
const width = ref(420);
const sorted = computed(() => {
  const byRate = mode.value === 'rate';
  return [...props.classes].sort((a, b) => {
    const difference = byRate
      ? (b.wrongRate ?? -1) - (a.wrongRate ?? -1) || b.total - a.total
      : b.wrong - a.wrong;
    return difference || a.classId - b.classId;
  });
});
let observer: ResizeObserver | undefined;

function selectClass(classId: number) {
  const clear = classId === props.selectedClassId && !props.selectedAction;
  emit('select', clear ? null : classId, null);
}
function selectAction(classId: number, action: FirstActionGroup) {
  emit('select', classId, props.selectedAction === action ? null : action);
}

function updateSelection() {
  if (!svg.value) return;
  select(svg.value)
    .selectAll<SVGGElement, ClassStats>('g.class-bar')
    .attr('aria-pressed', (d) => d.classId === props.selectedClassId);
}

function draw() {
  if (!svg.value) return;
  const rows = sorted.value;
  const chartWidth = Math.max(310, width.value);
  const chartHeight = Math.max(125, 40 + rows.length * 31);
  const left = 76;
  const right = 92;
  const plotEnd = chartWidth - right;
  const domainMax = mode.value === 'rate' ? 1 : Math.max(1, max(rows, (d) => d.total) ?? 1);
  const x = scaleLinear()
    .domain([0, domainMax])
    .range([left, plotEnd])
    .nice(mode.value === 'count' ? 4 : 0);
  const y = scaleBand<number>()
    .domain(rows.map((d) => d.classId))
    .range([8, chartHeight - 30])
    .padding(0.35);
  const root = select(svg.value)
    .attr('width', chartWidth)
    .attr('height', chartHeight)
    .attr('viewBox', `0 0 ${chartWidth} ${chartHeight}`);
  root.selectAll('*').remove();
  root
    .append('g')
    .attr('class', 'bar-axis')
    .attr('transform', `translate(${left},0)`)
    .call(
      axisLeft(y)
        .tickSize(0)
        .tickPadding(8)
        .tickFormat((id) => `班 ${id}`),
    )
    .call((g) => g.select('.domain').remove());
  root
    .append('g')
    .attr('class', 'bar-axis')
    .attr('transform', `translate(0,${chartHeight - 25})`)
    .call(
      axisBottom(x)
        .ticks(4)
        .tickFormat(mode.value === 'rate' ? format('.0%') : format('d'))
        .tickSizeOuter(0),
    );
  const groups = root
    .append('g')
    .selectAll<SVGGElement, ClassStats>('g')
    .data(rows)
    .join('g')
    .attr('class', 'class-bar')
    .attr('data-testid', 'class-bar')
    .attr('data-class-id', (d) => d.classId)
    .attr('data-wrong', (d) => d.wrong)
    .attr('data-total', (d) => d.total)
    .attr('transform', (d) => `translate(0,${y(d.classId)})`)
    .attr('role', 'button')
    .attr('tabindex', 0)
    .attr('aria-label', (d) =>
      d.wrongRate === null
        ? `班 ${d.classId}，未作答`
        : `班 ${d.classId}，${d.wrong} 人未独立首答正确，${d.total} 人作答，比例 ${format('.1%')(d.wrongRate)}`,
    )
    .style('cursor', 'pointer')
    .on('click', (_, d) => selectClass(d.classId))
    .on('keydown', (event: KeyboardEvent, d) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectClass(d.classId);
      }
    });
  groups
    .append('rect')
    .attr('class', 'class-bar-highlight')
    .attr('x', 1)
    .attr('y', -5)
    .attr('width', chartWidth - 2)
    .attr('height', y.bandwidth() + 10)
    .attr('fill', 'transparent');
  groups
    .append('rect')
    .attr('x', left)
    .attr('height', y.bandwidth())
    .attr('width', (d) => x(mode.value === 'rate' ? Number(d.total > 0) : d.total) - left)
    .attr('fill', '#e6e8eb');
  groups
    .append('rect')
    .attr('x', left)
    .attr('height', y.bandwidth())
    .attr('width', (d) => x(mode.value === 'rate' ? (d.wrongRate ?? 0) : d.wrong) - left)
    .attr('fill', '#bc3327');
  groups
    .append('text')
    .attr('x', plotEnd + 8)
    .attr('y', y.bandwidth() / 2)
    .attr('dy', '0.35em')
    .attr('font-size', 11)
    .attr('fill', '#30363b')
    .text((d) =>
      d.total === 0
        ? '未作答'
        : mode.value === 'rate'
          ? `${format('.1%')(d.wrongRate ?? 0)} · ${d.wrong}/${d.total}`
          : `${d.wrong} / ${d.total} 人`,
    );
  groups
    .append('title')
    .text(
      (d) =>
        `班 ${d.classId}\n未独立首答正确 ${d.wrong} / 答题 ${d.total} 人\n首答正确 ${d.correct} 人\n${d.wrongRate === null ? '无作答记录' : `未独立首答正确比例 ${format('.1%')(d.wrongRate)}`}`,
    );
  updateSelection();
}
watch([sorted, width], draw, { flush: 'post' });
watch(() => props.selectedClassId, updateSelection, { flush: 'post' });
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
  <div ref="host" class="class-chart" data-testid="class-error-chart">
    <div class="chart-mini-toolbar">
      <div class="chart-key">
        <span
          ><i class="legend-dot error" />未独立首答正确{{ mode === 'rate' ? '比例' : '人数' }}</span
        >
        <span
          ><i class="legend-dot total" />{{ mode === 'rate' ? '作答者为分母' : '答题人数' }}</span
        >
      </div>
      <label
        >显示
        <select v-model="mode" aria-label="班级柱状图指标">
          <option value="count">人数</option>
          <option value="rate">比例</option>
        </select></label
      >
    </div>
    <div v-if="problemId === null" class="empty-state">点选上方题目，查看各班作答情况。</div>
    <div v-else class="bar-scroll">
      <svg ref="svg" aria-label="所选题目各班的未独立首答正确统计" />
    </div>
    <p class="chart-note">点选班级可在右侧查看相关学生。未独立首答正确包含先求助。</p>
    <div
      v-if="selectedClass"
      class="class-actions"
      role="group"
      :aria-label="`班 ${selectedClass.classId} 的首次作答分组`"
    >
      <template v-if="selectedClass.total">
        <span>班 {{ selectedClass.classId }}</span>
        <button
          type="button"
          :aria-pressed="selectedAction === 'firstWrong'"
          @click="selectAction(selectedClass.classId, 'firstWrong')"
        >
          先答错 {{ selectedClass.firstWrongStudentIds.length }} 人
        </button>
        <button
          type="button"
          :aria-pressed="selectedAction === 'helpFirst'"
          @click="selectAction(selectedClass.classId, 'helpFirst')"
        >
          先求助 {{ selectedClass.helpFirstStudentIds.length }} 人
        </button>
      </template>
      <span v-else>班 {{ selectedClass.classId }} 未作答</span>
      <button class="button-quiet" type="button" @click="emit('select', null, null)">
        取消班级高亮
      </button>
    </div>
  </div>
</template>

<style scoped>
.class-chart {
  min-width: 0;
}
.chart-mini-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 2px 0 8px;
  color: var(--muted);
}
.chart-key {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.chart-key > span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.chart-mini-toolbar > label {
  white-space: nowrap;
}
.legend-dot {
  width: 9px;
  height: 9px;
  display: inline-block;
  flex: none;
}
.error {
  background: #bc3327;
}
.total {
  background: #e6e8eb;
}
.bar-scroll {
  max-height: 310px;
  overflow: auto;
}
.bar-scroll svg {
  display: block;
}
.chart-note {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 11px;
}
.class-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin-top: 7px;
  color: var(--muted);
  font-size: 11px;
}
.class-actions button {
  min-height: 26px;
  padding: 2px 7px;
}
.class-actions button[aria-pressed='true'] {
  border-color: #ba372b;
  color: #932c23;
  background: #fff0eb;
}
:deep(.bar-axis) {
  color: #626970;
  font-size: 11px;
}
:deep(.class-bar[aria-pressed='true'] > .class-bar-highlight) {
  fill: #fff0eb;
  stroke: #ba372b;
}
:deep(g[role='button']:focus) {
  outline: 2px solid var(--ink);
  outline-offset: -1px;
}
</style>
