<script setup lang="ts">
import { computed } from 'vue';
import type { DomainDefinition, StudentProfile } from '../types/analytics';
const props = defineProps<{
  student: StudentProfile | null;
  domains: DomainDefinition[];
  candidates: StudentProfile[];
}>();
const emit = defineEmits<{ select: [id: number | null] }>();
const outsideSelection = computed(
  () =>
    props.student !== null &&
    !props.candidates.some((item) => item.studentId === props.student?.studentId),
);
const percent = (value: number | null | undefined) =>
  value == null ? '—' : `${(100 * value).toFixed(1)}%`;
</script>

<template>
  <section class="student-detail" aria-label="学生数据明细">
    <div class="detail-heading">
      <strong>学生记录</strong>
      <select
        aria-label="选择学生查看明细"
        :value="student?.studentId ?? ''"
        @change="
          emit(
            'select',
            ($event.target as HTMLSelectElement).value
              ? Number(($event.target as HTMLSelectElement).value)
              : null,
          )
        "
      >
        <option value="">选取学生或点击折线</option>
        <option v-if="outsideSelection && student" :value="student.studentId">
          学生 {{ student.studentId }} · 当前筛选之外
        </option>
        <option v-for="item in candidates" :key="item.studentId" :value="item.studentId">
          学生 {{ item.studentId }} · {{ item.total }} 题
        </option>
      </select>
      <span v-if="student"
        >班级 {{ student.classIds.join(' / ') }} · {{ student.correct }}/{{ student.total }} 题正确
        · {{ percent(student.accuracy) }}</span
      >
      <span v-else>候选 {{ candidates.length }} 人；先点题目，再点班级或框选正确率范围。</span>
      <span v-if="outsideSelection" class="outside-selection">当前查看的学生在筛选范围之外</span>
    </div>
    <div class="detail-table-wrap">
      <table>
        <thead>
          <tr>
            <th>领域</th>
            <th v-for="domain in domains" :key="domain.id">{{ domain.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>正确 / 作答 · 正确率</th>
            <td v-for="domain in domains" :key="domain.id">
              {{
                !student
                  ? '—'
                  : student.scores[domain.id]?.total
                    ? `${student.scores[domain.id].correct}/${student.scores[domain.id].total} · ${percent(student.scores[domain.id].accuracy)}`
                    : '未作答'
              }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.student-detail {
  padding: 10px 16px 12px;
  border-top: 1px solid var(--line);
}
.detail-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
}
.detail-heading span {
  font-size: 11px;
  color: var(--muted);
}
.detail-heading select {
  max-width: 240px;
}
.detail-heading .outside-selection {
  color: #9c352a;
}
.detail-table-wrap {
  overflow-x: auto;
  margin-top: 8px;
}
table {
  width: 100%;
  border-collapse: collapse;
  white-space: nowrap;
  font-size: 11px;
}
th,
td {
  padding: 5px 9px;
  text-align: left;
  border: 1px solid #e7eaec;
}
thead,
tbody th {
  background: #fafafa;
  font-weight: 500;
}
</style>
