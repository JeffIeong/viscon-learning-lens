<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import AnalysisToolbar from './components/AnalysisToolbar.vue';
import QuestionHeatmap from './components/QuestionHeatmap.vue';
import ClassErrorBarChart from './components/ClassErrorBarChart.vue';
import StudentParallelCoordinates from './components/StudentParallelCoordinates.vue';
import StudentDetail from './components/StudentDetail.vue';
import { analyzeDataset, classesForQuestion } from './data/analytics';
import { DOMAIN_DEFINITIONS } from './data/domains';
import { availableClasses, loadDataset } from './services/dataset';
import type { DataScope, QuestionSort, QuestionStats, RawDataset } from './types/analytics';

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
const selectedClassId = ref<number | null>(null);
const selectedStudentId = ref<number | null>(null);
const activeDomain = ref<string | null>(null);
const brushedStudentIds = shallowRef<number[] | null>(null);
const chartKey = ref(0);
const parallelDomains = [...DOMAIN_DEFINITIONS];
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
const highlightedStudentIds = computed(() => {
  if (!selectedQuestion.value) return null;
  if (selectedClassId.value !== null)
    return (
      classRows.value.find((row) => row.classId === selectedClassId.value)?.errorStudentIds ?? []
    );
  return selectedQuestion.value.errorStudentIds;
});
const candidateStudents = computed(() => {
  let students = analysis.value?.students ?? [];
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
  () => analysis.value?.students.find((s) => s.studentId === selectedStudentId.value) ?? null,
);
const percent = (value: number) => `${(100 * value).toFixed(1)}%`;

function chooseQuestion(question: QuestionStats) {
  selectedProblemId.value = question.problemId;
  selectedClassId.value = null;
  selectedStudentId.value = null;
}
function resetFilters() {
  selectedClasses.value = [...classIds.value];
  sort.value = 'error';
  minStudents.value = 1;
  search.value = '';
  widthFactor.value = 0.35;
  activeDomain.value = null;
  selectedClassId.value = null;
  selectedStudentId.value = null;
  brushedStudentIds.value = null;
  chartKey.value++;
}
async function refreshDataset() {
  const thisRequest = ++requestId;
  busy.value = true;
  error.value = '';
  dataset.value = null;
  selectedProblemId.value = null;
  selectedClassId.value = null;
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
    const available = analyzeDataset(next, selectedClasses.value).questions;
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
  selectedClassId.value = null;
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
    selectedClassId.value = null;
    selectedStudentId.value = null;
  }
});
watch(selectedQuestion, (question) => {
  if (!question) selectedClassId.value = null;
});
onMounted(() => void refreshDataset());
</script>

<template>
  <main class="analysis-page">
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
      <button @click="refreshDataset">重试</button
      ><button v-if="scope === 'full'" @click="scope = 'demo'">返回五班案例</button>
    </div>
    <template v-else-if="analysis">
      <section class="heatmap-panel" aria-labelledby="heatmap-title">
        <div class="panel-heading">
          <h2 id="heatmap-title"><span class="panel-index">01</span>领域 × 题目</h2>
          <span
            >显示 {{ shownQuestionCount.toLocaleString() }} /
            {{ analysis.questions.length.toLocaleString() }} 题 · 人数 ≥ {{ minStudents }}</span
          ><button v-if="activeDomain" @click="activeDomain = null">显示全部领域</button>
        </div>
        <QuestionHeatmap
          :rows="heatmapRows"
          :selected-problem-id="selectedProblemId"
          :sort="sort"
          :min-students="minStudents"
          :search="search"
          :width-factor="widthFactor"
          @select="chooseQuestion"
          @domain-select="activeDomain = activeDomain === $event ? null : $event"
        />
      </section>
      <div class="selection-strip" aria-live="polite" data-testid="selection-summary">
        <template v-if="selectedQuestion"
          ><strong>题目 #{{ selectedQuestion.problemId }}</strong
          ><span>{{ selectedQuestion.studentCount }} 人作答</span
          ><span class="error-text"
            >{{ selectedQuestion.errorCount }} 人错误 ·
            {{ percent(selectedQuestion.errorRate) }}</span
          ><span>{{ percent(selectedQuestion.accuracy) }} 正确率</span
          ><span>{{ selectedQuestion.classes.length }} 个班</span
          ><span class="subtle"
            >先答错 {{ selectedQuestion.firstWrongCount }} · 先求助
            {{ selectedQuestion.helpFirstCount }}</span
          ><button
            @click="
              selectedProblemId = null;
              selectedStudentId = null;
            "
          >
            取消选题
          </button></template
        >
        <span v-else>点选一个题目方格，联动查看班级分布与学生的领域表现。</span>
      </div>
      <div class="linked-panels">
        <section class="bar-panel" aria-labelledby="bar-title">
          <div class="panel-heading">
            <h2 id="bar-title"><span class="panel-index">02</span>错误学生在哪些班</h2>
            <span>{{ selectedQuestion ? `题 #${selectedQuestion.problemId}` : '尚未选题' }}</span>
          </div>
          <ClassErrorBarChart
            :classes="classRows"
            :selected-class-id="selectedClassId"
            :problem-id="selectedQuestion?.problemId ?? null"
            @select="
              selectedClassId = $event;
              selectedStudentId = null;
            "
          />
        </section>
        <section class="parallel-panel" aria-labelledby="parallel-title">
          <div class="panel-heading">
            <h2 id="parallel-title"><span class="panel-index">03</span>学生的领域正确率</h2>
            <span>每线一人 · 当前候选 {{ candidateStudents.length }} 人</span>
          </div>
          <StudentParallelCoordinates
            :key="chartKey"
            :students="analysis.students"
            :domains="parallelDomains"
            :highlighted-student-ids="highlightedStudentIds"
            :selected-student-id="selectedStudentId"
            @student-select="selectedStudentId = $event"
            @brush-change="brushedStudentIds = $event"
          />
        </section>
      </div>
      <StudentDetail
        :student="selectedStudent"
        :domains="parallelDomains"
        :candidates="candidateStudents"
        @select="selectedStudentId = $event"
      />
      <footer class="data-footnote">
        <p>
          口径：所选班级内，同一学生同一题取最早记录；正确率 = 首遇正确人数 / 答题人数。「错误」按
          correct=0，包含先请求提示或分步。多领域题在相关行重复出现；各行不可相加。
        </p>
        <p>
          领域为项目人工分类，缺失值不补零。不同领域的题目构成不同，折线用于探索观察到的表现，不代表能力排名或知识先修关系。数据版本
          {{ dataset?.version }} ·
          <a
            href="https://sites.google.com/site/assistmentsdata/an-explanation-on-how-to-interpret-our-data-sets"
            target="_blank"
            rel="noreferrer"
            >官方字段说明</a
          >
        </p>
      </footer>
    </template>
  </main>
</template>
