<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import AnalysisToolbar from './components/AnalysisToolbar.vue';
import QuestionHeatmap from './components/QuestionHeatmap.vue';
import ClassErrorBarChart from './components/ClassErrorBarChart.vue';
import StudentParallelCoordinates from './components/StudentParallelCoordinates.vue';
import StudentDetail from './components/StudentDetail.vue';
import StudentStageChart from './components/StudentStageChart.vue';
import BehaviorFlow from './components/BehaviorFlow.vue';
import { analyzeDataset, classesForQuestion } from './data/analytics';
import { buildBehaviorFlow, compareStudents } from './data/behavior';
import { buildStudentStages } from './data/studentStages';
import { DOMAIN_DEFINITIONS } from './data/domains';
import { availableClasses, loadDataset } from './services/dataset';
import type {
  DataScope,
  FirstActionGroup,
  QuestionSort,
  QuestionStats,
  RawDataset,
} from './types/analytics';

const scope = ref<DataScope>(
  new URLSearchParams(location.search).get('scope') === 'full' ? 'full' : 'demo',
);
const dataset = shallowRef<RawDataset | null>(null);
const selectedClasses = ref<number[]>([]);
const sort = ref<QuestionSort>('error');
const minStudents = ref(1);
const search = ref('');
const widthFactor = ref(0.35);
const busy = ref(false);
const error = ref('');
const selectedProblemId = ref<number | null>(null);
const classSelection = ref<{ id: number; action: FirstActionGroup | null } | null>(null);
const selectedPathId = ref<string | null>(null);
const selectedSkillId = ref<number | null>(null);
const inspectorOpen = ref(false);
const stageCount = ref(4);
function selectClass(id: number | null, action: FirstActionGroup | null = null) {
  classSelection.value = id === null ? null : { id, action };
  selectedStudentId.value = null;
  selectedPathId.value = null;
  brushedStudentIds.value = null;
  chartKey.value++;
}
const selectedStudentId = ref<number | null>(null);
const activeDomain = ref<string | null>(null);
const brushedStudentIds = shallowRef<number[] | null>(null);
const chartKey = ref(0);
let requestId = 0;
const classIds = computed(() => (dataset.value ? availableClasses(dataset.value) : []));
const analysis = computed(() =>
  dataset.value ? analyzeDataset(dataset.value, selectedClasses.value) : null,
);
const selectedQuestion = computed(
  () => analysis.value?.questions.find((q) => q.problemId === selectedProblemId.value) ?? null,
);
const heatmapRows = computed(() =>
  (analysis.value?.domains ?? []).filter((d) => !activeDomain.value || d.id === activeDomain.value),
);
const shownQuestions = computed(() =>
  heatmapRows.value
    .flatMap((d) => d.questions)
    .filter(
      (q) =>
        q.studentCount >= minStudents.value &&
        String(q.problemId).includes(search.value.trim().replace(/^#/, '')),
    ),
);
const shownQuestionCount = computed(
  () => new Set(shownQuestions.value.map((q) => q.problemId)).size,
);
const classRows = computed(() =>
  selectedQuestion.value ? classesForQuestion(selectedQuestion.value, selectedClasses.value) : [],
);
const flow = computed(() =>
  buildBehaviorFlow(
    analysis.value?.encounters ?? [],
    selectedProblemId.value ?? -1,
    classSelection.value?.id ?? null,
    selectedSkillId.value,
  ),
);
const selectedPath = computed(
  () => flow.value.paths.find((path) => path.id === selectedPathId.value) ?? null,
);
const comparisonStudents = computed(() =>
  selectedProblemId.value === null
    ? (analysis.value?.students ?? [])
    : compareStudents(
        analysis.value?.students ?? [],
        analysis.value?.encounters ?? [],
        selectedProblemId.value,
      ),
);
const comparisonGroups = computed(() =>
  selectedQuestion.value
    ? [
        {
          id: 'firstWrong' as const,
          label: '先答错',
          color: '#526fa4',
          studentIds: flow.value.firstWrongStudentIds,
        },
        {
          id: 'helpFirst' as const,
          label: '先求助',
          color: '#a77c40',
          studentIds: flow.value.helpFirstStudentIds,
        },
      ]
    : [],
);
const parallelDomains = computed(() => {
  if (!selectedQuestion.value || flow.value.total === 0) return [...DOMAIN_DEFINITIONS];
  const ids = new Set(comparisonGroups.value.flatMap((group) => group.studentIds));
  const students = comparisonStudents.value.filter((student) => ids.has(student.studentId));
  return DOMAIN_DEFINITIONS.filter((domain) =>
    students.some((student) => student.scores[domain.id]?.accuracy != null),
  );
});
const highlightedStudentIds = computed(() => {
  if (!selectedQuestion.value) return null;
  if (selectedPath.value) return selectedPath.value.studentIds;
  switch (classSelection.value?.action) {
    case 'firstWrong':
      return flow.value.firstWrongStudentIds;
    case 'helpFirst':
      return flow.value.helpFirstStudentIds;
    default:
      return [...flow.value.firstWrongStudentIds, ...flow.value.helpFirstStudentIds];
  }
});
const candidateStudents = computed(() => {
  let students = comparisonStudents.value;
  if (highlightedStudentIds.value !== null) {
    const ids = new Set(highlightedStudentIds.value);
    students = students.filter((student) => ids.has(student.studentId));
  }
  if (brushedStudentIds.value !== null) {
    const ids = new Set(brushedStudentIds.value);
    students = students.filter((student) => ids.has(student.studentId));
  }
  return students;
});
const selectedStudent = computed(
  () => comparisonStudents.value.find((s) => s.studentId === selectedStudentId.value) ?? null,
);
// Use the same in-scope first encounters as the heatmap, including its selected
// question. The parallel-coordinate profiles intentionally exclude that question.
const studentEncounters = computed(
  () =>
    new Map(
      (analysis.value?.encounters ?? [])
        .filter((event) => event.studentId === selectedStudentId.value)
        .map((event) => [event.problemId, event]),
    ),
);
const studentStages = computed(() =>
  buildStudentStages(analysis.value?.encounters ?? [], selectedStudentId.value, stageCount.value),
);
const percent = (value: number) => `${(100 * value).toFixed(1)}%`;

function chooseQuestion(question: QuestionStats) {
  if (selectedProblemId.value === question.problemId) return;
  selectedProblemId.value = question.problemId;
  classSelection.value = null;
  selectedPathId.value = null;
  brushedStudentIds.value = null;
  chartKey.value++;
}
function selectPath(id: string | null) {
  selectedPathId.value = id;
  selectedStudentId.value = null;
}
function selectStudent(id: number | null) {
  selectedStudentId.value = id;
  if (id !== null) inspectorOpen.value = true;
}
function resetFilters() {
  selectedClasses.value = [...classIds.value];
  sort.value = 'error';
  minStudents.value = 1;
  search.value = '';
  widthFactor.value = 0.35;
  stageCount.value = 4;
  activeDomain.value = null;
  classSelection.value = null;
  selectedStudentId.value = null;
  selectedPathId.value = null;
  brushedStudentIds.value = null;
  chartKey.value++;
}
async function refreshDataset() {
  const thisRequest = ++requestId;
  busy.value = true;
  error.value = '';
  dataset.value = null;
  selectedProblemId.value = null;
  classSelection.value = null;
  selectedStudentId.value = null;
  brushedStudentIds.value = null;
  activeDomain.value = null;
  search.value = '';
  chartKey.value++;
  try {
    const next = await loadDataset(scope.value);
    if (thisRequest !== requestId) return;
    selectedClasses.value = availableClasses(next);
    dataset.value = next;
    const available = analysis.value?.questions ?? [];
    const initial =
      available.find((q) => q.problemId === 61117) ??
      [...available].sort((a, b) => b.errorCount - a.errorCount)[0];
    selectedProblemId.value = initial?.problemId ?? null;
  } catch (cause) {
    if (thisRequest === requestId)
      error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    if (thisRequest === requestId) busy.value = false;
  }
}
watch(scope, () => {
  const url = new URL(location.href);
  url.searchParams.set('scope', scope.value);
  history.replaceState(null, '', url);
  void refreshDataset();
});
watch(selectedClasses, () => {
  classSelection.value = null;
  selectedStudentId.value = null;
  brushedStudentIds.value = null;
  chartKey.value++;
});
watch(shownQuestions, () => {
  if (
    selectedProblemId.value !== null &&
    !shownQuestions.value.some((q) => q.problemId === selectedProblemId.value)
  ) {
    selectedProblemId.value = null;
    classSelection.value = null;
  }
});
watch(selectedQuestion, (question) => {
  if (!question) {
    classSelection.value = null;
    brushedStudentIds.value = null;
    chartKey.value++;
  }
  selectedPathId.value = null;
  selectedSkillId.value = question?.skillIds[0] ?? null;
});
watch(selectedSkillId, () => {
  selectedPathId.value = null;
  brushedStudentIds.value = null;
  chartKey.value++;
});
watch(classSelection, () => {
  selectedPathId.value = null;
});
const frame = ref<HTMLDivElement | null>(null);
const board = ref<HTMLElement | null>(null);
const scale = ref(1);
let frameObserver: ResizeObserver | undefined;
onMounted(() => {
  const viewport = frame.value!;
  const canvas = board.value!;
  const fit = () => {
    scale.value = viewport.getBoundingClientRect().width / canvas.offsetWidth;
  };
  fit();
  frameObserver = new ResizeObserver(fit);
  frameObserver.observe(viewport);
  void refreshDataset();
});
onBeforeUnmount(() => frameObserver?.disconnect());
</script>

<template>
  <div ref="frame" class="analysis-frame">
    <main ref="board" class="analysis-page" :style="{ transform: `scale(${scale})` }">
      <header class="page-header">
        <div class="title-line">
          <strong class="wordmark">VisCon</strong>
          <h1>题目与领域分析</h1>
          <span class="dataset-label">ASSISTments 2009–2010</span>
        </div>
        <div v-if="analysis" class="dataset-stats" data-testid="dataset-stats">
          <span
            ><b>{{ analysis.totalStudents.toLocaleString() }}</b> 学生</span
          ><span
            ><b>{{ selectedClasses.length }}</b> 班级</span
          ><span
            ><b>{{ analysis.questions.length.toLocaleString() }}</b> 题目</span
          ><span
            ><b>{{ analysis.totalEncounters.toLocaleString() }}</b> 学生–题目首遇</span
          >
        </div>
      </header>
      <AnalysisToolbar
        v-model:scope="scope"
        v-model:selected-classes="selectedClasses"
        v-model:sort="sort"
        v-model:min-students="minStudents"
        v-model:search="search"
        v-model:width-factor="widthFactor"
        :class-ids="classIds"
        :busy="busy"
        @reset="resetFilters"
      />
      <div v-if="busy" class="loading-state" role="status">正在载入与整理真实练习记录…</div>
      <div v-else-if="error" class="error-state" role="alert">
        <strong>数据暂时无法载入</strong>
        <p>{{ error }}</p>
        <button v-if="scope === 'full'" class="button-primary" @click="scope = 'demo'">
          返回五班案例
        </button>
        <button :class="scope === 'demo' ? 'button-primary' : undefined" @click="refreshDataset">
          重试
        </button>
      </div>
      <template v-else-if="analysis">
        <section class="heatmap-panel" aria-labelledby="heatmap-title">
          <div class="panel-heading">
            <h2 id="heatmap-title"><span class="panel-index">01</span>领域 × 题目</h2>
            <span
              >显示 {{ shownQuestionCount.toLocaleString() }} /
              {{ analysis.questions.length.toLocaleString() }} 题 · 人数 ≥ {{ minStudents }}</span
            ><button v-if="activeDomain" class="button-quiet" @click="activeDomain = null">
              显示全部领域
            </button>
          </div>
          <QuestionHeatmap
            :rows="heatmapRows"
            :active-domain-id="activeDomain"
            :selected-problem-id="selectedProblemId"
            :selected-student-id="selectedStudentId"
            :student-encounters="studentEncounters"
            :sort="sort"
            :min-students="minStudents"
            :search="search"
            :width-factor="widthFactor"
            @select="chooseQuestion"
            @clear-student="selectStudent(null)"
            @domain-select="activeDomain = activeDomain === $event ? null : $event"
          />
        </section>
        <div class="selection-strip" aria-live="polite" data-testid="selection-summary">
          <template v-if="selectedQuestion"
            ><strong>题目 #{{ selectedQuestion.problemId }}</strong
            ><span>{{ selectedQuestion.studentCount }} 人作答</span
            ><span class="error-text"
              >{{ selectedQuestion.errorCount }} 人未独立首答正确 ·
              {{ percent(selectedQuestion.errorRate) }}</span
            ><span>{{ percent(selectedQuestion.accuracy) }} 首答正确率</span
            ><span>{{ selectedQuestion.classes.length }} 个班</span
            ><span class="subtle"
              >先答错 {{ selectedQuestion.firstWrongCount }} · 先求助
              {{ selectedQuestion.helpFirstCount }}</span
            ><button class="button-quiet" @click="selectedProblemId = null">
              取消选题
            </button></template
          >
          <span v-else>点选一个题目，再比较各班的首答行为。</span>
        </div>
        <div class="linked-panels">
          <section class="bar-panel" aria-labelledby="bar-title">
            <div class="panel-heading">
              <h2 id="bar-title">各班首答表现</h2>
              <span>{{ selectedQuestion ? `题 #${selectedQuestion.problemId}` : '尚未选题' }}</span>
            </div>
            <ClassErrorBarChart
              :classes="classRows"
              :selected-class-id="classSelection?.id ?? null"
              :selected-action="classSelection?.action ?? null"
              :problem-id="selectedQuestion?.problemId ?? null"
              @select="selectClass"
            />
          </section>
          <section class="flow-panel" aria-labelledby="flow-title">
            <div class="panel-heading">
              <h2 id="flow-title">首答行为与后续表现</h2>
            </div>
            <div class="flow-context">
              <span
                >{{ classSelection ? `班 ${classSelection.id}` : '当前题全部班级' }} ·
                {{ flow.total }} 人</span
              >
              <label
                >知识点
                <select
                  v-model="selectedSkillId"
                  aria-label="后续练习知识点"
                  :disabled="!selectedQuestion?.skillIds.length"
                >
                  <option v-if="!selectedQuestion?.skillIds.length" :value="null">未标注</option>
                  <option v-for="id in selectedQuestion?.skillIds ?? []" :key="id" :value="id">
                    {{ id }} · {{ dataset?.skillNames[String(id)] ?? '未命名知识点' }}
                  </option>
                </select>
              </label>
            </div>
            <BehaviorFlow :result="flow" :selected-path-id="selectedPathId" @select="selectPath" />
          </section>
          <section class="parallel-panel" aria-labelledby="parallel-title">
            <div class="panel-heading">
              <h2 id="parallel-title">其他题目的领域正确率</h2>
              <span>每线一人 · 当前候选 {{ candidateStudents.length }} 人</span>
            </div>
            <StudentParallelCoordinates
              :key="chartKey"
              :students="comparisonStudents"
              :domains="parallelDomains"
              :comparison-groups="comparisonGroups"
              :highlighted-student-ids="highlightedStudentIds"
              :selected-action="classSelection?.action ?? null"
              :highlighted-class-id="classSelection?.id ?? null"
              :selected-student-id="selectedStudentId"
              @student-select="selectStudent"
              @brush-change="brushedStudentIds = $event"
            />
            <div class="comparison-note">
              <span v-if="selectedQuestion"
                >排除题 #{{ selectedQuestion.problemId }} · 固定两组参照</span
              >
              <span v-if="parallelDomains.length < DOMAIN_DEFINITIONS.length"
                >{{ DOMAIN_DEFINITIONS.length - parallelDomains.length }} 个领域无观测</span
              >
            </div>
            <details
              class="student-inspector"
              :open="inspectorOpen"
              @toggle="inspectorOpen = ($event.target as HTMLDetailsElement).open"
            >
              <summary>查看学生记录 · {{ candidateStudents.length }} 名候选</summary>
              <div class="inspector-content">
                <button class="button-quiet inspector-close" @click="inspectorOpen = false">
                  关闭记录
                </button>
                <StudentDetail
                  :student="selectedStudent"
                  :domains="DOMAIN_DEFINITIONS.slice()"
                  :candidates="candidateStudents"
                  @select="selectStudent"
                />
              </div>
            </details>
          </section>
          <section class="stage-panel" aria-labelledby="stage-title">
            <div class="panel-heading">
              <h2 id="stage-title">学生领域阶段变化</h2>
              <span>每列一个领域 · 各自观察阶段变化</span>
            </div>
            <StudentStageChart
              v-model:stage-count="stageCount"
              :result="studentStages"
              :domains="DOMAIN_DEFINITIONS.slice()"
            />
          </section>
        </div>
        <footer class="data-footnote">
          <span
            >设计参考 ·
            <a
              href="https://virtual.ieeevis.org/year/2020/paper_f-vast-1234.html"
              target="_blank"
              rel="noreferrer"
              >QLens · IEEE VIS 2020</a
            >
            ·
            <a
              href="https://eagereyes.org/publications/Bendix-InfoVis-2005"
              target="_blank"
              rel="noreferrer"
              >Parallel Sets · InfoVis 2005</a
            ></span
          >
          <span>
            班级范围内按学生 × 题目取首遇 · 缺失不补零 ·
            <a
              href="https://sites.google.com/site/assistmentsdata/an-explanation-on-how-to-interpret-our-data-sets"
              target="_blank"
              rel="noreferrer"
              >官方字段说明</a
            >
          </span>
        </footer>
      </template>
    </main>
  </div>
</template>
