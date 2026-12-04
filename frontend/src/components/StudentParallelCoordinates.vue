<script setup lang="ts">
/**
 * Horizontal-axis adaptation of Mike Bostock's D3 parallel coordinates:
 * https://observablehq.com/@d3/parallel-coordinates
 * Vue owns controls/state; D3 owns the SVG marks, axes, drag and brushes.
 * Rates are fractions internally. Missing observations are never imputed.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as d3 from 'd3';
import type {
  BrushRanges,
  DomainDefinition,
  FirstActionGroup,
  StudentProfile,
} from '../types/analytics';

interface ComparisonGroup {
  id: FirstActionGroup;
  label: string;
  color: string;
  studentIds: number[];
}

const props = defineProps<{
  students: StudentProfile[];
  domains: DomainDefinition[];
  highlightedStudentIds: number[] | null;
  selectedStudentId: number | null;
  selectedAction?: FirstActionGroup | null;
  highlightedClassId?: number | null;
  comparisonGroups?: ComparisonGroup[];
}>();
const emit = defineEmits<{
  studentSelect: [id: number | null];
  brushChange: [ids: number[] | null];
  orderChange: [ids: string[]];
}>();

const container = ref<HTMLDivElement | null>(null);
const svgElement = ref<SVGSVGElement | null>(null);
const width = ref(660);
const orderIds = ref<string[]>([]);
const orderMode = ref('semantic');
const editAxis = ref('');
const ranges = ref<BrushRanges>({});
const hoveredId = ref<number | null>(null);
let focusedStudentId: number | null = null;
const tooltip = ref<{ student: StudentProfile; x: number; y: number } | null>(null);
let resizeObserver: ResizeObserver | null = null;
let renderFrame = 0;
let brushFrame = 0;
let restoringBrushes = false;
let x = d3.scaleLinear().domain([0, 1]);
let y = d3.scalePoint<string>();

const orderedDomains = computed(() => {
  const byId = new Map(props.domains.map((domain) => [domain.id, domain]));
  return orderIds.value.flatMap((id) => {
    const domain = byId.get(id);
    return domain ? [domain] : [];
  });
});
const height = computed(() => Math.max(230, orderedDomains.value.length * 32 + 24));
const comparisonSummaries = computed(() => {
  const students = new Map(props.students.map((student) => [student.studentId, student]));
  return (props.comparisonGroups ?? []).map((group) => ({
    ...group,
    domains: new Map(
      props.domains.map((domain) => {
        const values = group.studentIds
          .flatMap((id) => {
            const value = students.get(id)?.scores[domain.id]?.accuracy;
            return value != null && Number.isFinite(value) ? [value] : [];
          })
          .sort(d3.ascending);
        return [
          domain.id,
          {
            values,
            count: values.length,
            median: values.length >= 4 ? d3.quantileSorted(values, 0.5)! : null,
            q1: d3.quantileSorted(values, 0.25),
            q3: d3.quantileSorted(values, 0.75),
          },
        ];
      }),
    ),
  }));
});
const hasComparison = computed(() => comparisonSummaries.value.length > 0);
const rangeEntries = computed(() => Object.entries(ranges.value));
const matches = computed<number[] | null>(() => {
  if (!rangeEntries.value.length) return null;
  return props.students
    .filter((student) =>
      rangeEntries.value.every(([id, [lo, hi]]) => {
        const value = student.scores[id]?.accuracy;
        return value != null && value >= lo - 1e-9 && value <= hi + 1e-9;
      }),
    )
    .map((student) => student.studentId);
});
const highlightedIds = computed(() =>
  props.highlightedStudentIds === null ? null : new Set(props.highlightedStudentIds),
);
const brushedIds = computed(() => (matches.value === null ? null : new Set(matches.value)));
const selectableStudents = computed(() =>
  props.students.filter(
    (student) =>
      (highlightedIds.value === null || highlightedIds.value.has(student.studentId)) &&
      (brushedIds.value === null || brushedIds.value.has(student.studentId)) &&
      orderedDomains.value.some((domain) => pointValue(student, domain.id) !== null),
  ),
);
const selectableIds = computed(() => new Set(selectableStudents.value.map((s) => s.studentId)));
const isSelectable = (student: StudentProfile) => selectableIds.value.has(student.studentId);
const visibleMatchCount = computed(() => matches.value?.length ?? props.students.length);
const cohortLabel = computed(() => {
  const label = props.selectedAction
    ? { firstWrong: '先答错', helpFirst: '先求助' }[props.selectedAction]
    : '未独立首答正确';
  return props.highlightedClassId == null
    ? '所选题' + label
    : '班 ' + props.highlightedClassId + ' · ' + label;
});
const cohortColor = computed(() => {
  if (hasComparison.value) return '#28466d';
  if (props.selectedAction === 'helpFirst') return '#a77c40';
  if (props.selectedAction === 'firstWrong') return '#526fa4';
  return '#28466d';
});
const highlightedCount = computed(() => {
  if (props.highlightedStudentIds === null) return null;
  const current = new Set(props.students.map((student) => student.studentId));
  return props.highlightedStudentIds.filter((id) => current.has(id)).length;
});
const editIndex = computed(() => orderIds.value.indexOf(editAxis.value));
const formatRate = (value: number | null | undefined) =>
  value == null ? '无记录' : d3.format('.0%')(value);

function applyOrderMode() {
  if (orderMode.value === 'semantic') orderIds.value = props.domains.map((domain) => domain.id);
  if (orderMode.value === 'median') {
    const medians = new Map(
      props.domains.map((domain) => [
        domain.id,
        d3.median(props.students, (student) => student.scores[domain.id]?.accuracy ?? undefined) ??
          Infinity,
      ]),
    );
    orderIds.value = props.domains
      .map((domain) => domain.id)
      .sort((a, b) => d3.ascending(medians.get(a) ?? Infinity, medians.get(b) ?? Infinity));
  }
  emit('orderChange', [...orderIds.value]);
  scheduleDraw();
}

function moveAxis(delta: number) {
  const from = editIndex.value;
  const to = from + delta;
  if (from < 0 || to < 0 || to >= orderIds.value.length) return;
  const next = [...orderIds.value];
  const [item] = next.splice(from, 1);
  if (!item) return;
  next.splice(to, 0, item);
  orderIds.value = next;
  orderMode.value = 'manual';
  emit('orderChange', next);
  scheduleDraw();
}

function resetBrushes() {
  ranges.value = {};
  emit('brushChange', null);
  scheduleDraw();
}

function pointValue(student: StudentProfile, id: string): number | null {
  const value = student.scores[id]?.accuracy;
  return value == null || !Number.isFinite(value) ? null : value;
}

function applyStyles(reorderMarks = false) {
  if (!svgElement.value) return;
  if (hoveredId.value !== null && !selectableIds.value.has(hoveredId.value)) {
    hoveredId.value = null;
    tooltip.value = null;
  }
  const selected = props.selectedStudentId;
  const hovered = hoveredId.value;
  const highlighted = highlightedIds.value;
  const brushed = brushedIds.value;
  const emphasized = (student: StudentProfile) =>
    isSelectable(student) && (student.studentId === selected || student.studentId === hovered);
  if (focusedStudentId === null || !selectableIds.value.has(focusedStudentId)) {
    focusedStudentId =
      selected !== null && selectableIds.value.has(selected)
        ? selected
        : (selectableStudents.value[0]?.studentId ?? null);
  }
  const baseOpacity = Math.max(0.025, Math.min(0.19, 38 / Math.max(1, props.students.length)));
  const stroke = (student: StudentProfile) =>
    emphasized(student) ? '#28466d' : isSelectable(student) ? cohortColor.value : '#667687';
  const opacity = (student: StudentProfile) => {
    if (emphasized(student)) return 1;
    if (brushed && !brushed.has(student.studentId)) return 0.018;
    if (!isSelectable(student)) return 0.035;
    if (highlighted) return 0.62;
    return brushed ? 0.55 : baseOpacity;
  };
  const paths = d3
    .select(svgElement.value)
    .selectAll<SVGPathElement, StudentProfile>('path.student-line');
  paths
    .attr('stroke', stroke)
    .attr('stroke-opacity', opacity)
    .attr('stroke-width', (student) => (emphasized(student) ? 2.3 : 1))
    .attr('data-selectable', (student) => String(isSelectable(student)))
    .attr('aria-disabled', (student) => String(!isSelectable(student)))
    .attr('tabindex', (student) =>
      isSelectable(student) && student.studentId === focusedStudentId ? 0 : -1,
    )
    .style('pointer-events', (student) => (isSelectable(student) ? 'stroke' : 'none'))
    .style('cursor', (student) => (isSelectable(student) ? 'pointer' : 'default'))
    .attr('aria-pressed', (student) => String(student.studentId === selected))
    .attr('data-brush-match', (student) => String(!brushed || brushed.has(student.studentId)))
    .attr('data-highlighted', (student) => String(highlighted?.has(student.studentId) ?? false));
  const active = document.activeElement;
  const markHasFocus =
    active instanceof SVGElement &&
    svgElement.value.contains(active) &&
    active.matches('.student-line, .isolated-point');
  // Moving a focused SVG node drops browser focus. Only reorder on pointer
  // hover or redraw, never during a mark's focus/blur or keyboard navigation.
  if (reorderMarks && !markHasFocus) {
    paths.filter(isSelectable).raise();
    paths.filter(emphasized).raise();
  }
  d3.select(svgElement.value)
    .selectAll<SVGCircleElement, IsolatedPoint>('circle.isolated-point')
    .attr('fill', (point) => stroke(point.student))
    .attr('fill-opacity', (point) => opacity(point.student))
    .attr('r', (point) => (emphasized(point.student) ? 3.5 : 2.2))
    .attr('data-selectable', (point) => String(isSelectable(point.student)))
    .attr('aria-disabled', (point) => String(!isSelectable(point.student)))
    .attr('aria-pressed', (point) => String(point.student.studentId === selected))
    .style('pointer-events', (point) => (isSelectable(point.student) ? 'all' : 'none'))
    .style('cursor', (point) => (isSelectable(point.student) ? 'pointer' : 'default'));
  if (
    active instanceof SVGElement &&
    svgElement.value.contains(active) &&
    active.matches('.student-line, .isolated-point') &&
    !selectableIds.value.has(Number(active.getAttribute('data-student-id')))
  ) {
    active.blur();
  }
}

function showTooltip(event: PointerEvent | MouseEvent, student: StudentProfile) {
  if (!isSelectable(student)) return;
  const panelWidth = 254;
  const panelHeight = 140 + orderedDomains.value.length * 23;
  tooltip.value = {
    student,
    x: Math.max(8, Math.min(event.clientX + 15, window.innerWidth - panelWidth - 12)),
    y: Math.max(8, Math.min(event.clientY + 12, window.innerHeight - panelHeight - 12)),
  };
  if (hoveredId.value !== student.studentId) {
    hoveredId.value = student.studentId;
    applyStyles(true);
  }
}

function hideTooltip() {
  tooltip.value = null;
  hoveredId.value = null;
  applyStyles();
}

function selectStudent(student: StudentProfile) {
  if (!isSelectable(student)) return;
  emit('studentSelect', props.selectedStudentId === student.studentId ? null : student.studentId);
}

function focusStudent(event: FocusEvent, student: StudentProfile) {
  if (!isSelectable(student)) {
    (event.currentTarget as SVGElement).blur();
    return;
  }
  focusedStudentId = student.studentId;
  const bounds = (event.currentTarget as SVGElement).getBoundingClientRect();
  showTooltip(
    { clientX: bounds.x + bounds.width / 2, clientY: bounds.y + 30 } as MouseEvent,
    student,
  );
  // A pointer click focuses its mark between mousedown and mouseup. Do not
  // reorder paths here: moving the focused node can cancel that native click.
  d3.select(svgElement.value)
    .selectAll<SVGPathElement, StudentProfile>('path.student-line')
    .attr('tabindex', (item) =>
      isSelectable(item) && item.studentId === focusedStudentId ? 0 : -1,
    );
}

function handleStudentKey(event: KeyboardEvent, student: StudentProfile) {
  if (!isSelectable(student)) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    selectStudent(student);
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    const candidates = selectableStudents.value;
    const index = candidates.findIndex((item) => item.studentId === student.studentId);
    const target =
      candidates[
        (index + (event.key === 'ArrowRight' ? 1 : -1) + candidates.length) % candidates.length
      ];
    if (target) {
      focusedStudentId = target.studentId;
      applyStyles();
      d3.select(svgElement.value)
        .selectAll<SVGPathElement, StudentProfile>('path.student-line')
        .filter((item) => item.studentId === target.studentId)
        .node()
        ?.focus();
    }
  }
}

function scheduleDraw() {
  cancelAnimationFrame(renderFrame);
  renderFrame = requestAnimationFrame(draw);
}

interface IsolatedPoint {
  student: StudentProfile;
  domainId: string;
  value: number;
}

function draw() {
  if (!svgElement.value) return;
  const domains = orderedDomains.value;
  const marginLeft = 126;
  const marginRight = hasComparison.value ? 79 : 25;
  x = d3
    .scaleLinear()
    .domain([0, 1])
    .range([marginLeft, width.value - marginRight])
    .clamp(true);
  y = d3
    .scalePoint<string>()
    .domain(domains.map((domain) => domain.id))
    .range([hasComparison.value ? 35 : 24, height.value - 32]);
  const svg = d3
    .select(svgElement.value)
    .attr('width', width.value)
    .attr('height', height.value)
    .attr('viewBox', `0 0 ${width.value} ${height.value}`);
  svg.selectAll('*').remove();
  svg
    .append('title')
    .text('学生领域正确率平行坐标。每条折线代表一名学生，每条水平轴代表一个领域。');
  svg
    .append('desc')
    .text('每轴均为 0 到 100%。在水平轴上拖选可筛选学生，多个范围取交集。缺少记录时折线断开。');

  // Light vertical guides align the same percentage across every domain axis.
  svg
    .append('g')
    .attr('aria-hidden', 'true')
    .selectAll('line')
    .data([0, 0.25, 0.5, 0.75, 1])
    .join('line')
    .attr('x1', (tick) => x(tick))
    .attr('x2', (tick) => x(tick))
    .attr('y1', 16)
    .attr('y2', height.value - 20)
    .attr('stroke', '#e9edf0');

  const path = d3
    .line<[string, number | null]>()
    .defined(([, value]) => value !== null)
    .x(([, value]) => x(value ?? 0))
    .y(([id]) => y(id) ?? 0);
  svg
    .append('g')
    .attr('class', 'student-lines')
    .attr('fill', 'none')
    .selectAll<SVGPathElement, StudentProfile>('path')
    .data(props.students, (student) => student.studentId)
    .join('path')
    .attr('class', 'student-line')
    .attr('data-testid', 'student-line')
    .attr('data-student-id', (student) => student.studentId)
    .attr('d', (student) =>
      path(domains.map((domain) => [domain.id, pointValue(student, domain.id)])),
    )
    .attr('role', 'button')
    .attr(
      'aria-label',
      (student) =>
        `学生 ${student.studentId}，${student.total} 题，正确率 ${formatRate(student.accuracy)}`,
    )
    .on('pointerenter pointermove', (event: PointerEvent, student) => showTooltip(event, student))
    .on('pointerleave', hideTooltip)
    .on('click', (_event: MouseEvent, student) => selectStudent(student))
    .on('keydown', handleStudentKey)
    .on('focus', focusStudent)
    .on('blur', hideTooltip);

  const isolated: IsolatedPoint[] = [];
  for (const student of props.students) {
    domains.forEach((domain, index) => {
      const value = pointValue(student, domain.id);
      if (value === null) return;
      const previous = domains[index - 1];
      const next = domains[index + 1];
      if (
        (!previous || pointValue(student, previous.id) === null) &&
        (!next || pointValue(student, next.id) === null)
      )
        isolated.push({ student, domainId: domain.id, value });
    });
  }
  const isolatedLayer = svg.append('g');
  isolatedLayer
    .selectAll<SVGCircleElement, IsolatedPoint>('circle')
    .data(isolated)
    .join('circle')
    .attr('class', 'isolated-point')
    .attr('role', 'button')
    // One keyboard stop per student is provided by its path, including single-point paths.
    .attr('tabindex', -1)
    .attr('aria-label', (point) => `学生 ${point.student.studentId}，${formatRate(point.value)}`)
    .attr('cx', (point) => x(point.value))
    .attr('cy', (point) => y(point.domainId) ?? 0)
    .attr('data-student-id', (point) => point.student.studentId)
    .on('pointerenter pointermove', (event: PointerEvent, point) =>
      showTooltip(event, point.student),
    )
    .on('pointerleave', hideTooltip)
    .on('click', (_event, point) => selectStudent(point.student))
    .on('keydown', (event: KeyboardEvent, point) => handleStudentKey(event, point.student))
    .on('focus', (event: FocusEvent, point) => focusStudent(event, point.student))
    .on('blur', hideTooltip);

  const axes = svg
    .append('g')
    .attr('class', 'domain-axes')
    .selectAll<SVGGElement, DomainDefinition>('g.domain-axis')
    .data(domains, (domain) => domain.id)
    .join('g')
    .attr('class', 'domain-axis')
    .attr('data-domain-id', (domain) => domain.id)
    .attr('transform', (domain) => `translate(0,${y(domain.id) ?? 0})`);
  axes.each(function (_domain, index) {
    d3.select(this)
      .append('g')
      .attr('class', 'rate-axis')
      .call(
        d3
          .axisBottom(x)
          .tickValues(hasComparison.value && index !== 0 ? [] : [0, 0.25, 0.5, 0.75, 1])
          .tickFormat(d3.format('.0%'))
          .tickSize(hasComparison.value ? 0 : 3),
      )
      .call((group) => group.select('.domain').attr('stroke', '#bac3cb'))
      .call((group) => group.selectAll('.tick line').attr('stroke', '#bac3cb'))
      .call((group) =>
        group
          .selectAll('.tick text')
          .attr('fill', '#536170')
          .attr('font-size', 10)
          .attr('y', hasComparison.value ? -14 : 9),
      );
  });

  if (hasComparison.value) {
    svg
      .append('text')
      .attr('x', width.value - 8)
      .attr('y', 19)
      .attr('text-anchor', 'end')
      .attr('font-size', 10)
      .attr('fill', '#646c74')
      .text('有效人数');
    axes
      .append('text')
      .attr('class', 'group-coverage')
      .attr('x', width.value - 8)
      .attr('y', 4)
      .attr('text-anchor', 'end')
      .attr('font-size', 11)
      .attr('fill', '#646c74')
      .text((domain) =>
        comparisonSummaries.value
          .map((group) => group.domains.get(domain.id)?.count ?? 0)
          .join(' / '),
      );
  }

  const axisLabels = axes
    .append('text')
    .attr('class', 'domain-label')
    .attr('x', 7)
    .attr('y', 4)
    .attr('fill', '#26323e')
    .attr('font-size', 12)
    .attr('font-weight', 500)
    .attr('tabindex', 0)
    .attr('role', 'button')
    .attr('aria-label', (domain) => `${domain.label}，上下方向键调整轴顺序`)
    .style('cursor', 'grab')
    .style('user-select', 'none')
    .text((domain) => domain.label)
    .on('keydown', (event: KeyboardEvent, domain) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      editAxis.value = domain.id;
      moveAxis(event.key === 'ArrowUp' ? -1 : 1);
      requestAnimationFrame(() => {
        d3.select(svgElement.value)
          .selectAll<SVGTextElement, DomainDefinition>('text.domain-label')
          .filter((item) => item.id === domain.id)
          .node()
          ?.focus();
      });
    });
  axisLabels
    .append('title')
    .text(
      (domain) =>
        `${domain.description}\n拖动或用上下方向键调整领域顺序；排序不表示相关或先修关系。`,
    );
  axisLabels.call(
    d3
      .drag<SVGTextElement, DomainDefinition>()
      .on('start', function (_event, domain) {
        editAxis.value = domain.id;
        d3.select(this).style('cursor', 'grabbing').attr('fill', '#28466d');
      })
      .on('drag', function (event, domain) {
        const origin = y(domain.id) ?? 0;
        d3.select(this).attr(
          'y',
          Math.max(12, Math.min(height.value - 30, origin + event.y)) - origin,
        );
      })
      .on('end', function (event, domain) {
        const origin = y(domain.id) ?? 0;
        const position = origin + event.y;
        let destination = 0;
        let distance = Infinity;
        domains.forEach((candidate, index) => {
          const candidateDistance = Math.abs((y(candidate.id) ?? 0) - position);
          if (candidateDistance < distance) {
            destination = index;
            distance = candidateDistance;
          }
        });
        const next = orderIds.value.filter((id) => id !== domain.id);
        next.splice(destination, 0, domain.id);
        orderIds.value = next;
        orderMode.value = 'manual';
        emit('orderChange', next);
        scheduleDraw();
      }),
  );

  restoringBrushes = true;
  axes.each(function (domain) {
    const brush = d3
      .brushX<unknown>()
      .extent([
        [marginLeft, -9],
        [width.value - marginRight, 8],
      ])
      .on('brush end', (event: d3.D3BrushEvent<unknown>) => {
        if (restoringBrushes) return;
        const selection = event.selection as [number, number] | null;
        const next = { ...ranges.value };
        if (selection) next[domain.id] = [x.invert(selection[0]), x.invert(selection[1])];
        else delete next[domain.id];
        ranges.value = next;
        cancelAnimationFrame(brushFrame);
        brushFrame = requestAnimationFrame(() => {
          applyStyles();
          emit('brushChange', matches.value);
        });
      });
    const group = d3
      .select(this)
      .append('g')
      .attr('class', 'domain-brush')
      .attr('data-testid', `brush-${domain.id}`)
      .call(brush);
    group
      .selectAll('.selection')
      .attr('fill', '#526fa4')
      .attr('fill-opacity', 0.12)
      .attr('stroke', '#526fa4');
    const range = ranges.value[domain.id];
    if (range) group.call(brush.move, [x(range[0]), x(range[1])]);
  });
  restoringBrushes = false;
  const summaryLayer = svg
    .append('g')
    .attr('class', 'comparison-summaries')
    .attr('pointer-events', 'none');
  comparisonSummaries.value.forEach((group, index) => {
    const offset = (index - (comparisonSummaries.value.length - 1) / 2) * 12;
    const medianLine = d3
      .line<DomainDefinition>()
      .defined((domain) => group.domains.get(domain.id)?.median != null)
      .x((domain) => x(group.domains.get(domain.id)?.median ?? 0))
      .y((domain) => (y(domain.id) ?? 0) + offset);
    summaryLayer
      .append('path')
      .attr('class', 'group-median')
      .attr('data-group-id', group.id)
      .attr('d', medianLine(domains))
      .attr('fill', 'none')
      .attr('stroke', group.color)
      .attr('stroke-width', 1.6)
      .attr('stroke-opacity', 0.8);
    domains.forEach((domain) => {
      const summary = group.domains.get(domain.id)!;
      const axisY = (y(domain.id) ?? 0) + offset;
      const marks = summaryLayer
        .append('g')
        .attr('data-testid', 'cohort-summary')
        .attr('data-group-id', group.id)
        .attr('data-domain-id', domain.id)
        .attr('data-count', summary.count)
        .attr('aria-label', `${group.label}，${domain.label}，${summary.count} 人有记录`);
      if (summary.median !== null) {
        marks
          .append('line')
          .attr('class', 'group-iqr')
          .attr('x1', x(summary.q1!))
          .attr('x2', x(summary.q3!))
          .attr('y1', axisY)
          .attr('y2', axisY)
          .attr('stroke', group.color)
          .attr('stroke-width', 3.2);
        marks
          .append('path')
          .attr('d', d3.symbol(d3.symbolDiamond).size(30)())
          .attr('transform', `translate(${x(summary.median)},${axisY})`)
          .attr('fill', group.color);
      } else {
        marks
          .selectAll('circle')
          .data(summary.values)
          .join('circle')
          .attr('cx', (value) => x(value))
          .attr('cy', axisY)
          .attr('r', 2.6)
          .attr('fill', group.color);
      }
    });
  });
  // Single-domain students otherwise sit beneath brush overlays and cannot be inspected.
  isolatedLayer.raise();
  applyStyles(true);
}

watch(
  () => props.domains,
  (domains) => {
    const ids = new Set(domains.map((domain) => domain.id));
    orderIds.value = [
      ...orderIds.value.filter((id) => ids.has(id)),
      ...domains.map((domain) => domain.id).filter((id) => !orderIds.value.includes(id)),
    ];
    if (!ids.has(editAxis.value)) editAxis.value = domains[0]?.id ?? '';
    const nextRanges = Object.fromEntries(
      Object.entries(ranges.value).filter(([id]) => ids.has(id)),
    );
    const removedRange = Object.keys(nextRanges).length !== Object.keys(ranges.value).length;
    ranges.value = nextRanges;
    if (orderMode.value !== 'manual') applyOrderMode();
    else scheduleDraw();
    if (removedRange) emit('brushChange', matches.value);
  },
  { immediate: true },
);

watch(
  () => props.students,
  () => {
    tooltip.value = null;
    hoveredId.value = null;
    if (orderMode.value === 'median') applyOrderMode();
    else scheduleDraw();
    if (rangeEntries.value.length) emit('brushChange', matches.value);
  },
);
watch([selectableIds, () => props.selectedStudentId, cohortColor], () => applyStyles(true));
watch(comparisonSummaries, scheduleDraw);

onMounted(async () => {
  await nextTick();
  resizeObserver = new ResizeObserver((entries) => {
    const measured = entries[0]?.contentRect.width ?? 660;
    const nextWidth = Math.max(470, Math.floor(measured));
    if (width.value !== nextWidth) {
      width.value = nextWidth;
      scheduleDraw();
    }
  });
  if (container.value) resizeObserver.observe(container.value);
  scheduleDraw();
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  cancelAnimationFrame(renderFrame);
  cancelAnimationFrame(brushFrame);
  d3.select(svgElement.value).selectAll('*').on('.drag', null).on('.brush', null).remove();
});
</script>

<template>
  <div class="parallel-coordinates" data-testid="parallel-coordinates">
    <div class="parallel-toolbar">
      <details class="parallel-settings">
        <summary aria-label="坐标设置">坐标设置</summary>
        <div class="parallel-settings-content">
          <label
            >轴顺序
            <select v-model="orderMode" aria-label="平行坐标轴顺序" @change="applyOrderMode">
              <option value="semantic">领域顺序</option>
              <option value="median">中位正确率 ↑</option>
              <option value="manual">手动顺序</option>
            </select>
          </label>
          <label class="axis-edit"
            >调整
            <select v-model="editAxis" aria-label="选择要调整顺序的领域">
              <option v-for="domain in orderedDomains" :key="domain.id" :value="domain.id">
                {{ domain.label }}
              </option>
            </select>
          </label>
          <div class="axis-moves" role="group" aria-label="移动领域轴">
            <button
              type="button"
              :disabled="editIndex <= 0"
              aria-label="领域轴上移"
              title="领域轴上移"
              @click="moveAxis(-1)"
            >
              ↑
            </button>
            <button
              type="button"
              :disabled="editIndex < 0 || editIndex >= orderIds.length - 1"
              aria-label="领域轴下移"
              title="领域轴下移"
              @click="moveAxis(1)"
            >
              ↓
            </button>
          </div>
        </div>
      </details>
      <button type="button" :disabled="!rangeEntries.length" @click="resetBrushes">清除刷选</button>
    </div>
    <div class="parallel-key">
      <template v-if="hasComparison">
        <span v-for="group in comparisonGroups" :key="group.id">
          <i class="line-swatch" :style="{ borderColor: group.color }" />
          {{ group.label }} {{ group.studentIds.length }} 人
        </span>
      </template>
      <span v-else
        ><i class="line-swatch" />全部 {{ students.length.toLocaleString() }} 名学生</span
      >
      <span v-if="highlightedCount !== null"
        ><i class="line-swatch" :style="{ borderColor: cohortColor }" />{{
          hasComparison ? '当前筛选' : cohortLabel
        }}
        {{ highlightedCount }} 人</span
      >
      <span v-if="selectedStudentId !== null"
        ><i class="line-swatch selected" />学生 {{ selectedStudentId }}</span
      >
      <span v-if="hasComparison" class="summary-key">◆ 中位数 · ━ 四分位距</span>
    </div>
    <div ref="container" class="parallel-scroll">
      <svg
        ref="svgElement"
        class="parallel-svg"
        :height="height"
        role="group"
        aria-label="学生领域正确率平行坐标图"
      />
      <div v-if="!students.length || !domains.length" class="parallel-empty">
        当前范围没有可比较的领域记录。
      </div>
    </div>
    <div class="parallel-footnote">
      <span aria-live="polite">{{
        rangeEntries.length
          ? `刷选 ${visibleMatchCount} / ${students.length} 人 · ${rangeEntries.length} 个领域取交集`
          : '在水平轴上拖选正确率范围；仅可点选高亮学生，灰色背景不可选。'
      }}</span>
      <span>{{
        hasComparison
          ? '两组固定参照；不足 4 人显示实际点。'
          : '无记录处断线；轴顺序不代表相关或先修关系。'
      }}</span>
    </div>
    <div v-if="rangeEntries.length" class="brush-ranges" aria-label="当前刷选范围">
      <button
        v-for="[id, range] in rangeEntries"
        :key="id"
        type="button"
        @click="
          () => {
            const next = { ...ranges };
            delete next[id];
            ranges = next;
            emit('brushChange', matches);
            scheduleDraw();
          }
        "
      >
        {{ domains.find((domain) => domain.id === id)?.label }} {{ formatRate(range[0]) }}–{{
          formatRate(range[1])
        }}
        ×
      </button>
    </div>
    <Teleport to="body">
      <div
        v-if="tooltip"
        class="parallel-tooltip"
        role="tooltip"
        :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
      >
        <strong>学生 {{ tooltip.student.studentId }}</strong>
        <div class="tooltip-class">班级 {{ tooltip.student.classIds.join('、') }}</div>
        <div class="tooltip-total">
          {{ tooltip.student.correct }} / {{ tooltip.student.total }} 题正确 ·
          {{ formatRate(tooltip.student.accuracy) }}
        </div>
        <table>
          <tbody>
            <tr v-for="domain in orderedDomains" :key="domain.id">
              <td>{{ domain.label }}</td>
              <td>{{ formatRate(tooltip.student.scores[domain.id]?.accuracy) }}</td>
              <td>{{ tooltip.student.scores[domain.id]?.total ?? 0 }} 题</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.parallel-coordinates {
  min-width: 0;
  color: var(--ink, #26323e);
  font-size: 12px;
}
.parallel-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 7px 4px;
  justify-content: flex-end;
}
.parallel-toolbar button,
.parallel-toolbar summary,
.parallel-toolbar select {
  min-height: 26px;
  font-size: 11px;
  padding: 3px 7px;
}
.parallel-settings {
  position: relative;
}
.parallel-settings > summary {
  border: 1px solid var(--control-border, #cdd4da);
  border-radius: 3px;
  background: white;
  color: var(--muted, #536170);
  cursor: pointer;
}
.parallel-settings-content {
  position: absolute;
  right: 0;
  top: calc(100% + 5px);
  z-index: 15;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  width: 360px;
  padding: 12px;
  background: white;
  border: 1px solid var(--control-border, #cdd4da);
}
.parallel-toolbar label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--muted, #536170);
}
.axis-moves {
  display: inline-flex;
}
.axis-moves button {
  width: 32px;
  padding: 0;
  font-size: 15px;
}
.axis-moves button:first-child {
  border-start-end-radius: 0;
  border-end-end-radius: 0;
}
.axis-moves button:last-child {
  margin-inline-start: -1px;
  border-start-start-radius: 0;
  border-end-start-radius: 0;
}
.axis-moves button:focus-visible {
  position: relative;
}
.axis-edit {
  margin-left: 7px;
}
.parallel-key {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  padding: 2px 7px 5px;
  color: var(--muted, #536170);
  font-size: 11px;
}
.parallel-key span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.line-swatch {
  width: 17px;
  height: 0;
  border-top: 2px solid #85929f;
  display: inline-block;
}
.line-swatch.selected {
  border-color: #28466d;
}
.summary-key {
  margin-left: auto;
  font-size: 10px;
}
.parallel-scroll {
  overflow-x: auto;
  width: 100%;
  position: relative;
}
.parallel-svg {
  display: block;
  min-width: 470px;
  overflow: visible;
}
.parallel-empty {
  position: absolute;
  inset: 40% 20px auto 130px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--muted, #536170);
  padding: 8px;
  text-align: center;
}
.parallel-footnote {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 10px;
  line-height: 1.6;
  padding: 0 7px 4px;
  color: var(--muted, #536170);
}
.brush-ranges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 0 12px 8px;
}
.brush-ranges button {
  min-height: 27px;
  border-radius: 3px;
  border-color: #ccd5e3;
  background: #f3f6fa;
  color: #28466d;
  font-size: 11px;
}
.brush-ranges button:hover {
  border-color: #8fa4bf;
  background: #e9eff7;
}
:deep(.student-line:focus-visible),
:deep(.domain-label:focus-visible) {
  outline: 2px solid #17212b;
  outline-offset: 3px;
}

.parallel-tooltip {
  position: fixed;
  z-index: 250;
  width: 254px;
  padding: 10px 12px;
  box-sizing: border-box;
  border: 1px solid #b9c3cc;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 3px 14px #17212b1c;
  color: #26323e;
  font:
    12px/1.5 system-ui,
    sans-serif;
  pointer-events: none;
}
.parallel-tooltip strong {
  font-size: 13px;
}
.tooltip-class {
  color: #536170;
  overflow-wrap: anywhere;
}
.tooltip-total {
  padding: 5px 0;
  border-bottom: 1px solid #e4e8ec;
  margin-bottom: 4px;
}
.parallel-tooltip table {
  border-collapse: collapse;
  width: 100%;
  font-variant-numeric: tabular-nums;
}
.parallel-tooltip td {
  padding: 2px 0;
}
.parallel-tooltip td:not(:first-child) {
  text-align: right;
}
.parallel-tooltip td:last-child {
  color: #536170;
}
</style>
