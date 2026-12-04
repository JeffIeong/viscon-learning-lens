import { computed, createApp, h, ref } from 'vue';
import StudentStageChart from '../../../frontend/src/components/StudentStageChart.vue';
import { analyzeDataset } from '../../../frontend/src/data/analytics';
import { DOMAIN_DEFINITIONS } from '../../../frontend/src/data/domains';
import { buildStudentStages } from '../../../frontend/src/data/studentStages';
import { availableClasses, loadDataset } from '../../../frontend/src/services/dataset';

// Loaded only by the HTML response intercepted in student-stage.spec.ts. The
// application does not import this harness or expose a route for the prototype.
const dataset = await loadDataset('demo');
const allClasses = availableClasses(dataset);
const students = [...new Set(dataset.rows.map((row) => row[2]))].sort((a, b) => a - b);

createApp({
  setup() {
    const selectedStudent = ref<number | null>(null);
    const selectedClasses = ref([...allClasses]);
    const stageCount = ref(4);
    const encounters = computed(() => analyzeDataset(dataset, selectedClasses.value).encounters);
    const result = computed(() =>
      buildStudentStages(encounters.value, selectedStudent.value, stageCount.value),
    );
    return () =>
      h('main', { class: 'fixture-panel' }, [
        h('div', { class: 'fixture-controls' }, [
          h('label', [
            '测试学生',
            h(
              'select',
              {
                'aria-label': '测试学生',
                value: selectedStudent.value ?? '',
                onChange: (event: Event) => {
                  const value = (event.target as HTMLSelectElement).value;
                  selectedStudent.value = value === '' ? null : Number(value);
                },
              },
              [
                h('option', { value: '' }, '未选择'),
                ...students.map((student) => h('option', { value: student }, String(student))),
              ],
            ),
          ]),
          h('button', { onClick: () => (selectedClasses.value = []) }, '清空测试班级'),
          h(
            'button',
            {
              onClick: () => {
                selectedClasses.value = [...allClasses];
                selectedStudent.value = null;
              },
            },
            '重置测试筛选',
          ),
        ]),
        h(StudentStageChart, {
          result: result.value,
          domains: DOMAIN_DEFINITIONS.slice(),
          stageCount: stageCount.value,
          'onUpdate:stageCount': (value: number) => (stageCount.value = value),
        }),
      ]);
  },
}).mount('#app');
