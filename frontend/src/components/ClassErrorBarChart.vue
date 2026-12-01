<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { axisBottom, axisLeft, format, max, scaleBand, scaleLinear, select } from 'd3';
import type { ClassStats } from '../types/analytics';

const props = defineProps<{
  classes: ClassStats[];
  selectedClassId: number | null;
  problemId: number | null;
}>();
const emit = defineEmits<{ select: [classId: number | null] }>();
const host = ref<HTMLDivElement>();
const svg = ref<SVGSVGElement>();
const mode = ref<'count' | 'rate'>('count');
const width = ref(420);
const sorted = computed(() =>
  [...props.classes].sort((a, b) => b.wrong - a.wrong || a.classId - b.classId),
);
let observer: ResizeObserver | undefined;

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
    .attr('data-testid', 'class-bar')
    .attr('data-class-id', (d) => d.classId)
    .attr('data-wrong', (d) => d.wrong)
    .attr('data-total', (d) => d.total)
    .attr('transform', (d) => `translate(0,${y(d.classId)})`)
    .attr('role', 'button')
    .attr('tabindex', 0)
    .attr('aria-pressed', (d) => d.classId === props.selectedClassId)
    .attr(
      'aria-label',
      (d) => `班 ${d.classId}，错误 ${d.wrong} 人，答题 ${d.total} 人。点击查看这些学生。`,
    )
    .style('cursor', 'pointer')
    .on('click', (_, d) => emit('select', d.classId === props.selectedClassId ? null : d.classId))
    .on('keydown', (event: KeyboardEvent, d) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        emit('select', d.classId === props.selectedClassId ? null : d.classId);
      }
    });
  groups
    .append('rect')
    .attr('x', 1)
    .attr('y', -5)
    .attr('width', chartWidth - 2)
    .attr('height', y.bandwidth() + 10)
    .attr('fill', (d) => (d.classId === props.selectedClassId ? '#fff0eb' : 'transparent'))
    .attr('stroke', (d) => (d.classId === props.selectedClassId ? '#ba372b' : 'none'));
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
        `班 ${d.classId}\n错误 ${d.wrong} / 答题 ${d.total} 人\n正确 ${d.correct} 人\n${d.wrongRate === null ? '无作答记录' : `错误率 ${format('.1%')(d.wrongRate)}`}`,
    );
}
watch([() => props.classes, () => props.selectedClassId, mode, width], draw, { flush: 'post' });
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
      <span><i class="legend-dot error" />错误人数 <i class="legend-dot total" />答题人数</span>
      <label
        >显示
        <select v-model="mode" aria-label="班级柱状图指标">
          <option value="count">人数</option>
          <option value="rate">比例</option>
        </select></label
      >
    </div>
    <div v-if="problemId === null" class="empty-state">点选上方题目，查看错误学生的班级分布。</div>
    <div v-else class="bar-scroll">
      <svg ref="svg" aria-label="所选题目的错误人数与答题总人数，按班级排列" />
    </div>
    <p class="chart-note">点击班级，右侧突出该班在这道题上错误的学生。灰条为该班答题总人数。</p>
    <button v-if="selectedClassId !== null" type="button" @click="emit('select', null)">
      取消班 {{ selectedClassId }} 高亮
    </button>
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
.chart-mini-toolbar > span {
  display: flex;
  align-items: center;
  gap: 5px;
}
.legend-dot {
  width: 9px;
  height: 9px;
  display: inline-block;
}
.error {
  background: #bc3327;
}
.total {
  background: #e6e8eb;
  margin-left: 6px;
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
:deep(.bar-axis) {
  color: #626970;
  font-size: 11px;
}
:deep(g[role='button']:focus) {
  outline: 2px solid var(--ink);
  outline-offset: -1px;
}
</style>
