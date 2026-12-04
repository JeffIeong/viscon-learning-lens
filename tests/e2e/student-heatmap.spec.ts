import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import type { RawDataset, RawRow } from '../../frontend/src/types/analytics';

const studentId = 77970;
const fixture = JSON.parse(
  readFileSync(new URL('../../data/demo.json', import.meta.url), 'utf8'),
) as RawDataset;
// Independent fixture calculation: do not use the production aggregation or profile,
// which intentionally excludes the current question from the parallel coordinates.
const firstEncounters = new Map<number, RawRow>();
for (const row of fixture.rows.filter((row) => row[2] === studentId)) {
  const previous = firstEncounters.get(row[3]);
  if (!previous || row[0] < previous[0]) firstEncounters.set(row[3], row);
}
const expectedResult = (problemId: number) => {
  const row = firstEncounters.get(problemId);
  return row ? (row[4] === 1 ? 'correct' : 'incorrect') : 'unobserved';
};

async function selectStudent(page: Page) {
  await page.locator('.student-inspector summary').click();
  await page.getByLabel('选择学生查看明细').selectOption(String(studentId));
  await expect(page.getByTestId('student-heatmap-key')).toContainText(String(studentId));
  // Close only the inspector, retaining the selected student and chart linking.
  await page.locator('.student-inspector summary').click();
}

test('correct-only student outlines and unanswered gray cells preserve aggregate heatmap statistics', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  const cells = page.getByTestId('question-cell');
  const aggregateSnapshot = () =>
    cells.evaluateAll((items) =>
      items.map((item) => ({
        problem: Number(item.getAttribute('data-problem-id')),
        domain: item.getAttribute('data-domain-id'),
        fill: item.getAttribute('fill'),
        width: item.getAttribute('width'),
      })),
    );
  const before = await aggregateSnapshot();
  await selectStudent(page);
  const legend = page.getByTestId('student-heatmap-key');
  await expect(legend).toContainText('首答正确');
  await expect(legend).toContainText('未独立首答正确');
  await expect(legend).toContainText('无框');
  await expect(legend).not.toContainText('灰虚线');
  expect(await aggregateSnapshot()).toEqual(
    before.map((cell) => ({
      ...cell,
      fill: firstEncounters.has(cell.problem) ? cell.fill : '#e1e4e8',
    })),
  );
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await expect(page.getByTestId('selection-summary')).toContainText('56 人未独立首答正确');

  expect(firstEncounters.size).toBe(139);
  expect([...firstEncounters.values()].filter((row) => row[4] === 1)).toHaveLength(54);
  const statuses = await cells.evaluateAll((items) =>
    items.map((item) => ({
      problem: Number(item.getAttribute('data-problem-id')),
      result: item.getAttribute('data-student-result'),
    })),
  );
  expect(statuses.filter((cell) => cell.result !== expectedResult(cell.problem))).toEqual([]);
  expect(new Set(statuses.map((cell) => cell.result))).toEqual(
    new Set(['correct', 'incorrect', 'unobserved']),
  );
  const correctCells = before.filter((cell) => firstEncounters.get(cell.problem)?.[4] === 1);
  const overlays = page.locator('rect.student-result-outline');
  await expect(overlays).toHaveCount(correctCells.length);
  const marks = await overlays.evaluateAll((items) =>
    items.map((item) => ({
      problem: Number(item.getAttribute('data-problem-id')),
      domain: item.getAttribute('data-domain-id'),
      result: item.getAttribute('data-result'),
      stroke: item.getAttribute('stroke'),
      dashed: Boolean(item.getAttribute('stroke-dasharray')),
      pointerEvents: getComputedStyle(item).pointerEvents,
    })),
  );
  const key = (cell: { domain: string | null; problem: number }) =>
    `${cell.domain}:${cell.problem}`;
  expect(marks.map(key).sort()).toEqual(correctCells.map(key).sort());
  expect(
    marks.filter(
      (mark) =>
        mark.result !== 'correct' ||
        mark.stroke !== '#16804a' ||
        mark.dashed ||
        mark.pointerEvents !== 'none',
    ),
  ).toEqual([]);

  // The selected anchor retains its result and selection caps, with no incorrect outline.
  await page.getByLabel('搜索题号').fill('61117');
  const anchor = page.locator('[data-testid="question-cell"][data-problem-id="61117"]').first();
  await expect(anchor).toHaveAttribute('data-student-result', 'incorrect');
  await expect(anchor).toHaveAttribute('aria-pressed', 'true');
  await expect(anchor).toHaveAttribute('aria-label', /77970.*(求助|提示)/);
  await expect(page.locator('rect.student-result-outline[data-problem-id="61117"]')).toHaveCount(0);
  await expect(page.locator('path.question-selection-caps').first()).toBeAttached();
  await anchor.focus();
  await expect(page.getByRole('tooltip')).toContainText(String(studentId));
  await expect(page.getByRole('tooltip')).toContainText(/求助|提示/);

  // Switching people must restore red cells the next student answered, and gray
  // out records observed only for the previous student (including across rows).
  await page.getByLabel('搜索题号').fill('');
  await page.locator('.student-inspector summary').click();
  await page.getByLabel('选择学生查看明细').selectOption('77955');
  await page.locator('.student-inspector summary').click();
  const otherAnswered = new Set(
    fixture.rows.filter((row) => row[2] === 77955).map((row) => row[3]),
  );
  expect(
    before.some((cell) => otherAnswered.has(cell.problem) && !firstEncounters.has(cell.problem)),
  ).toBe(true);
  expect(
    before.some((cell) => !otherAnswered.has(cell.problem) && firstEncounters.has(cell.problem)),
  ).toBe(true);
  expect(await aggregateSnapshot()).toEqual(
    before.map((cell) => ({
      ...cell,
      fill: otherAnswered.has(cell.problem) ? cell.fill : '#e1e4e8',
    })),
  );
  await page.getByRole('button', { name: '清除学生标记', exact: true }).click();
  expect(await aggregateSnapshot()).toEqual(before);
  expect(errors).toEqual([]);
});

test('student linking survives heatmap navigation and narrow cells, then clears by keyboard', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await selectStudent(page);
  const legend = page.getByTestId('student-heatmap-key');
  await page.getByLabel('题目顺序').selectOption('id');
  await page.getByLabel('至少答题人数').fill('2');
  await page.getByLabel('格子宽度缩放').fill('0.15');
  await expect(legend).toContainText(String(studentId));
  await page.getByLabel('至少答题人数').fill('1');
  const widths = await page
    .getByTestId('question-cell')
    .evaluateAll((items) => items.map((item) => Number(item.getAttribute('width'))));
  expect(Math.min(...widths)).toBe(2);

  // Navigating to another answered question must retain the person being traced.
  await page.getByLabel('搜索题号').fill('52864');
  const correctCell = page
    .locator('[data-testid="question-cell"][data-problem-id="52864"]')
    .first();
  await expect(correctCell).toHaveAttribute('data-student-result', 'correct');
  await correctCell.focus();
  await page.keyboard.press('Enter');
  await expect(correctCell).toHaveAttribute('aria-pressed', 'true');
  await expect(legend).toContainText(String(studentId));
  await expect(correctCell).toHaveAttribute('data-student-result', 'correct');
  const domain = await correctCell.getAttribute('data-domain-id');
  await page.getByLabel('搜索题号').fill('');
  const domainButtons = page.getByTestId('question-heatmap').locator('button.domain-label');
  await domainButtons.filter({ hasText: '数与运算' }).click();
  await expect(domainButtons).toHaveCount(1);
  await expect(legend).toContainText(String(studentId));
  await page.getByRole('button', { name: '显示全部领域' }).click();
  await page.getByLabel('搜索题号').fill('52864');
  await expect(
    page.locator(
      `[data-testid="question-cell"][data-problem-id="52864"][data-domain-id="${domain}"]`,
    ),
  ).toHaveAttribute('data-student-result', 'correct');

  const clear = page.getByRole('button', { name: '清除学生标记', exact: true });
  await clear.focus();
  await page.keyboard.press('Enter');
  await expect(legend).toHaveCount(0);
  await expect(page.locator('rect.student-result-outline')).toHaveCount(0);
  await expect(page.locator('[data-testid="question-cell"][data-student-result]')).toHaveCount(0);
  await expect(correctCell).toHaveAttribute('aria-pressed', 'true');
});

test('empty heatmap filters retain the student while global scope changes clear stale marks', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await selectStudent(page);
  await page.getByLabel('搜索题号').fill('999999999999');
  await expect(page.getByTestId('question-cell')).toHaveCount(0);
  await expect(page.locator('rect.student-result-outline')).toHaveCount(0);
  await expect(page.getByTestId('student-heatmap-key')).toContainText(String(studentId));
  await page.getByLabel('搜索题号').fill('');
  await expect(page.locator('rect.student-result-outline').first()).toBeAttached();
  await page.locator('.class-picker summary').click();
  await page.locator('.class-menu').getByRole('button', { name: '清空', exact: true }).click();
  await expect(page.getByTestId('student-heatmap-key')).toHaveCount(0);
  await expect(page.getByTestId('question-cell')).toHaveCount(0);
  await page.locator('.class-menu').getByRole('button', { name: '全选', exact: true }).click();
  await expect(page.getByTestId('question-cell').first()).toBeVisible();
  await expect(page.locator('rect.student-result-outline')).toHaveCount(0);
  await expect(page.locator('[data-testid="question-cell"][data-student-result]')).toHaveCount(0);

  // With no anchor question, the student picker contains all students again.
  await page.locator('.class-picker summary').click();
  await selectStudent(page);
  await page.getByRole('button', { name: '重置筛选' }).click();
  await expect(page.getByTestId('student-heatmap-key')).toHaveCount(0);
  await expect(page.locator('rect.student-result-outline')).toHaveCount(0);
});
