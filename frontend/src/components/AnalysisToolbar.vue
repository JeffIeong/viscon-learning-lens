<script setup lang="ts">
import type { DataScope, QuestionSort } from '../types/analytics';

const props = defineProps<{
  scope: DataScope;
  classIds: number[];
  selectedClasses: number[];
  sort: QuestionSort;
  minStudents: number;
  search: string;
  widthFactor: number;
  busy: boolean;
}>();
const emit = defineEmits<{
  'update:scope': [value: DataScope];
  'update:selectedClasses': [value: number[]];
  'update:sort': [value: QuestionSort];
  'update:minStudents': [value: number];
  'update:search': [value: string];
  'update:widthFactor': [value: number];
  reset: [];
}>();
function toggleClass(id: number) {
  const next = new Set(props.selectedClasses);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  emit(
    'update:selectedClasses',
    [...next].sort((a, b) => a - b),
  );
}
</script>

<template>
  <div class="analysis-toolbar" aria-label="分析筛选">
    <label
      >数据
      <select
        :value="scope"
        :disabled="busy"
        data-testid="scope-select"
        @change="emit('update:scope', ($event.target as HTMLSelectElement).value as DataScope)"
      >
        <option value="demo">五班案例</option>
        <option value="full">全量数据</option>
      </select>
    </label>
    <details class="class-picker">
      <summary>班级 {{ selectedClasses.length }} / {{ classIds.length }}</summary>
      <div class="class-menu">
        <div class="class-actions">
          <button
            type="button"
            :disabled="busy"
            @click="emit('update:selectedClasses', [...classIds])"
          >
            全选
          </button>
          <button type="button" :disabled="busy" @click="emit('update:selectedClasses', [])">
            清空
          </button>
        </div>
        <div class="class-options">
          <label v-for="id in classIds" :key="id">
            <input
              type="checkbox"
              :checked="selectedClasses.includes(id)"
              :disabled="busy"
              @change="toggleClass(id)"
            />
            班 {{ id }}
          </label>
        </div>
      </div>
    </details>
    <span class="toolbar-divider" />
    <label
      >题目顺序
      <select
        :value="sort"
        @change="emit('update:sort', ($event.target as HTMLSelectElement).value as QuestionSort)"
      >
        <option value="error">错误率 ↓</option>
        <option value="students">答题人数 ↓</option>
        <option value="id">题号 ↑</option>
      </select>
    </label>
    <label
      >至少答题人数
      <input
        class="number-input"
        aria-label="至少答题人数"
        type="number"
        min="1"
        step="1"
        :value="minStudents"
        @input="
          emit(
            'update:minStudents',
            Math.max(1, Math.floor(Number(($event.target as HTMLInputElement).value) || 1)),
          )
        "
      />
    </label>
    <label
      >题号
      <input
        class="search-input"
        aria-label="搜索题号"
        placeholder="搜索题号…"
        type="search"
        :value="search"
        @input="emit('update:search', ($event.target as HTMLInputElement).value)"
      />
    </label>
    <label class="width-control"
      >宽度
      <input
        aria-label="格子宽度缩放"
        type="range"
        min="0.15"
        max="2"
        step="0.05"
        :value="widthFactor"
        @input="emit('update:widthFactor', Number(($event.target as HTMLInputElement).value))"
      />
      <output>{{ widthFactor.toFixed(2) }} px/人</output>
    </label>
    <button type="button" :disabled="busy" @click="emit('reset')">重置筛选</button>
  </div>
</template>

<style scoped>
.analysis-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  background: #fafafa;
}
label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  white-space: nowrap;
}
.toolbar-divider {
  height: 22px;
  border-left: 1px solid var(--line);
}
.number-input {
  width: 58px;
}
.search-input {
  width: 125px;
}
.width-control input {
  width: 80px;
  accent-color: var(--accent);
}
.width-control output {
  font-size: 11px;
  min-width: 62px;
}
.class-picker {
  position: relative;
}
summary {
  border: 1px solid #c9ced2;
  padding: 5px 9px;
  background: #fff;
  cursor: pointer;
  border-radius: 3px;
}
.class-menu {
  position: absolute;
  left: 0;
  top: calc(100% + 6px);
  z-index: 20;
  width: 245px;
  padding: 10px;
  background: white;
  border: 1px solid var(--line);
  box-shadow: 0 3px 12px #0002;
}
.class-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.class-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
  max-height: 240px;
  overflow-y: auto;
}
.class-options label {
  cursor: pointer;
  color: var(--ink);
}
</style>
