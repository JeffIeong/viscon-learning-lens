import type { DataScope, RawDataset, RawRow } from '../types/analytics';

const expectedColumns = [
  'order',
  'classId',
  'student',
  'problem',
  'correct',
  'action',
  'hints',
  'attempts',
  'skills',
];
const cache = new Map<DataScope, RawDataset>();

export function validateDataset(input: unknown): RawDataset {
  const data = input as Partial<RawDataset> | null;
  if (
    !data ||
    data.schema !== 1 ||
    !Array.isArray(data.rows) ||
    !data.rows.length ||
    JSON.stringify(data.columns) !== JSON.stringify(expectedColumns) ||
    !['demo', 'full'].includes(String(data.scope)) ||
    typeof data.version !== 'string' ||
    !data.skillNames ||
    typeof data.skillNames !== 'object'
  ) {
    throw new Error('数据格式不兼容：需要 build_data.py 生成的 schema 1 数据。');
  }
  for (const row of data.rows) {
    if (
      !Array.isArray(row) ||
      row.length !== 9 ||
      !row.slice(0, 8).every((v) => Number.isFinite(v) && typeof v === 'number') ||
      ![0, 1].includes(row[4]) ||
      ![0, 1, 2].includes(row[5]) ||
      !Array.isArray(row[8]) ||
      !row[8].every((skill) => Number.isInteger(skill))
    ) {
      throw new Error('数据包含无法解析的练习记录，请重新导出。');
    }
  }
  return data as RawDataset;
}

export async function loadDataset(scope: DataScope): Promise<RawDataset> {
  const cached = cache.get(scope);
  if (cached) return cached;
  const response = await fetch(`${import.meta.env.BASE_URL}data/${scope}.json`);
  if (!response.ok)
    throw new Error(
      `无法载入${scope === 'full' ? '全量' : '五班案例'}数据（HTTP ${response.status}）。请运行 npm run data:sync。`,
    );
  let input: unknown;
  try {
    input = await response.json();
  } catch {
    throw new Error(
      '数据文件不存在或不是 JSON。全量数据请先运行 python build_data.py，再运行 npm run data:sync。',
    );
  }
  const data = validateDataset(input);
  if (data.scope !== scope) throw new Error('数据范围与文件名不一致，请重新同步数据。');
  cache.set(scope, data);
  return data;
}

export function availableClasses(dataset: RawDataset): number[] {
  return [...new Set(dataset.rows.map((row: RawRow) => row[1]))].sort((a, b) => a - b);
}
