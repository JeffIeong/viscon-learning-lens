import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DOMAIN_DEFINITIONS } from '../../frontend/src/data/domains';
import type { RawDataset, RawRow } from '../../frontend/src/types/analytics';

const demo = JSON.parse(
  readFileSync(new URL('../../data/demo.json', import.meta.url), 'utf8'),
) as RawDataset;
// Reconstruct the first encounters directly from the raw fixture. The authored
// taxonomy supplies only labels/membership; no production aggregation is used.
function firstEncounters(studentId: number) {
  const first = new Map<number, RawRow>();
  for (const row of demo.rows.filter((item) => item[2] === studentId)) {
    const previous = first.get(row[3]);
    if (!previous || row[0] < previous[0]) first.set(row[3], row);
  }
  return [...first.values()].sort((a, b) => a[0] - b[0] || a[3] - b[3]);
}

function domainsForRow(row: RawRow) {
  if (!row[8].length) return ['missing'];
  return [
    ...new Set(
      row[8].map(
        (skill) =>
          DOMAIN_DEFINITIONS.find((domain) => domain.skillIds.includes(skill))?.id ??
          'unclassified',
      ),
    ),
  ];
}

async function inspectStudent(page: Page, studentId: number) {
  const details = page.locator('.student-inspector');
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await details.locator('summary').click();
  }
  await page.getByLabel('选择学生查看明细').selectOption(String(studentId));
  await expect(page.getByTestId('student-heatmap-key')).toContainText(String(studentId));
}

async function assertRealStages(page: Page, studentId: number, count: number) {
  const records = firstEncounters(studentId);
  const boundaries = Array.from({ length: count + 1 }, (_, index) =>
    Math.floor((index * records.length) / count),
  );
  await expect(page.getByTestId('stage-range')).toHaveCount(count);
  const axes = await page.getByTestId('stage-range').evaluateAll((items) =>
    items.map((item) => ({
      index: Number(item.getAttribute('data-stage-index')),
      start: Number(item.getAttribute('data-start-ordinal')),
      end: Number(item.getAttribute('data-end-ordinal')),
      total: Number(item.getAttribute('data-total')),
    })),
  );
  expect(axes).toEqual(
    boundaries.slice(0, -1).map((start, index) => ({
      index,
      start: start + 1,
      end: boundaries[index + 1],
      total: boundaries[index + 1]! - start,
    })),
  );
  expect(axes.reduce((sum, axis) => sum + axis.total, 0)).toBe(records.length);
  const expected = boundaries.slice(0, -1).flatMap((start, index) => {
    const block = records.slice(start, boundaries[index + 1]);
    return DOMAIN_DEFINITIONS.flatMap((domain) => {
      const rows = block.filter((row) => domainsForRow(row).includes(domain.id));
      if (!rows.length) return [];
      const correct = rows.reduce((sum, row) => sum + row[4], 0);
      return [
        { domain: domain.id, index, total: rows.length, correct, accuracy: correct / rows.length },
      ];
    });
  });
  const points = await page.getByTestId('stage-point').evaluateAll((items) =>
    items.map((item) => ({
      domain: item.getAttribute('data-domain-id')!,
      index: Number(item.getAttribute('data-stage-index')),
      total: Number(item.getAttribute('data-total')),
      correct: Number(item.getAttribute('data-correct')),
      accuracy: Number(item.getAttribute('data-accuracy')),
    })),
  );
  const byPoint = (a: { domain: string; index: number }, b: { domain: string; index: number }) =>
    a.index - b.index || a.domain.localeCompare(b.domain);
  expect(points.sort(byPoint)).toEqual(expected.sort(byPoint));
}

async function assertDomainColumns(page: Page) {
  const columns = page.getByTestId('stage-domain-column');
  await expect(columns).toHaveCount(DOMAIN_DEFINITIONS.length);
  const layout = await columns.evaluateAll((items) =>
    items.map((item) => {
      const bounds = item.getBoundingClientRect();
      return {
        domain: item.getAttribute('data-domain-id'),
        left: bounds.left,
        right: bounds.right,
        top: bounds.top,
        width: bounds.width,
        markDomains: [
          ...item.querySelectorAll('[data-testid="stage-point"], [data-testid="stage-segment"]'),
        ].map((mark) => mark.getAttribute('data-domain-id')),
        ticks: [...item.querySelectorAll('[data-testid="stage-domain-y-axis"] .tick text')].map(
          (tick) => ({ label: tick.textContent, y: tick.getBoundingClientRect().top }),
        ),
      };
    }),
  );
  expect(layout.map((column) => column.domain)).toEqual(
    DOMAIN_DEFINITIONS.map((domain) => domain.id),
  );
  for (const [index, column] of layout.entries()) {
    expect(column.markDomains.every((domain) => domain === column.domain)).toBe(true);
    expect(column.ticks.map((tick) => tick.label)).toEqual(['0%', '50%', '100%']);
    expect(column.width).toBeGreaterThan(100);
    expect(Math.abs(column.top - layout[0]!.top)).toBeLessThan(1);
    for (const [tickIndex, tick] of column.ticks.entries()) {
      expect(Math.abs(tick.y - layout[0]!.ticks[tickIndex]!.y)).toBeLessThan(1);
    }
    if (index > 0) expect(column.left).toBeGreaterThanOrEqual(layout[index - 1]!.right - 1);
  }
  const axes = page.getByTestId('stage-domain-y-axis');
  await expect(axes).toHaveCount(DOMAIN_DEFINITIONS.length);
  for (const axis of await axes.all()) {
    await expect(axis).toHaveAttribute('data-min', '0');
    await expect(axis).toHaveAttribute('data-max', '1');
  }
}

test('domain columns stay beside the group view and retain shared linking and brushes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  const stages = page.getByTestId('student-stage-chart');
  const group = page.getByTestId('parallel-coordinates');
  await expect(stages).toBeVisible();
  await expect(group).toBeVisible();
  await expect(stages.locator('.stage-empty')).toBeVisible();
  await expect(page.getByTestId('stage-range')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
  const brush = page.getByTestId('brush-number').locator('.overlay');
  const brushBounds = await brush.boundingBox();
  if (!brushBounds) throw new Error('Number domain brush is missing');
  await page.mouse.move(brushBounds.x + 1, brushBounds.y + 2);
  await page.mouse.down();
  await page.mouse.move(brushBounds.x + brushBounds.width + 2, brushBounds.y + 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.brush-ranges')).toContainText('数与运算');
  const brushText = await page.locator('.brush-ranges').textContent();
  const brushMatches = () =>
    page
      .locator('[data-testid="student-line"][data-brush-match="true"]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-student-id')).sort());
  const originalMatches = await brushMatches();
  await inspectStudent(page, 77970);
  await expect(page.locator('.detail-heading')).toContainText('54/138 题正确');
  await expect(stages).toBeVisible();
  await expect(group).toBeVisible();
  await expect(stages.locator('.stage-empty')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toHaveValue('4');
  expect(firstEncounters(77970)).toHaveLength(139);
  expect(firstEncounters(77970).some((row) => row[3] === 61117)).toBe(true);
  await assertRealStages(page, 77970, 4);
  await assertDomainColumns(page);
  await expect(page.getByTestId('stage-range')).toHaveCount(4);

  await page.getByLabel('学习阶段数').selectOption('6');
  await expect(page.getByTestId('stage-range')).toHaveCount(6);
  await assertRealStages(page, 77970, 6);
  await assertDomainColumns(page);
  await expect(group).toBeVisible();
  await expect(page.locator('.brush-ranges')).toHaveText(brushText!);
  await expect.poll(brushMatches).toEqual(originalMatches);
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await expect(page.getByTestId('selection-summary')).toContainText('56 人未独立首答正确');
  await expect(
    page.locator('[data-testid="question-cell"][data-student-result="unobserved"]').first(),
  ).toHaveAttribute('fill', '#e1e4e8');

  await page.setViewportSize({ width: 960, height: 600 });
  await expect
    .poll(async () => {
      const panel = await page.locator('.stage-panel').boundingBox();
      const groupPanel = await page.locator('.parallel-panel').boundingBox();
      const chart = await page.getByTestId('student-stage-chart').boundingBox();
      return (
        !!panel &&
        !!groupPanel &&
        !!chart &&
        (panel.x + panel.width <= groupPanel.x + 1 ||
          groupPanel.x + groupPanel.width <= panel.x + 1 ||
          panel.y + panel.height <= groupPanel.y + 1 ||
          groupPanel.y + groupPanel.height <= panel.y + 1) &&
        chart.x >= panel.x &&
        chart.x + chart.width <= panel.x + panel.width + 1 &&
        chart.y + chart.height <= panel.y + panel.height + 1
      );
    })
    .toBe(true);

  await expect(group).toBeVisible();
  await expect(page.locator('.brush-ranges')).toHaveText(brushText!);
  await expect.poll(brushMatches).toEqual(originalMatches);
  await expect(
    page.locator('[data-testid="student-line"][data-student-id="77970"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.locator('[data-testid="student-line"][data-selectable="false"]').first(),
  ).toHaveCSS('pointer-events', 'none');
  await page.getByRole('button', { name: '清除刷选', exact: true }).click();
  await inspectStudent(page, 77955);
  await assertRealStages(page, 77955, 6);
  await expect(page.getByTestId('student-heatmap-key')).toContainText('77955');
  expect(
    await page
      .getByTestId('stage-domain-column')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-domain-id'))),
  ).toEqual(DOMAIN_DEFINITIONS.map((domain) => domain.id));

  await page.locator('.class-picker summary').click();
  await page.locator('.class-menu').getByRole('button', { name: '清空', exact: true }).click();
  await expect(group).toBeVisible();
  await expect(stages).toBeVisible();
  await expect(stages.locator('.stage-empty')).toBeVisible();
  await expect(page.getByTestId('stage-range')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
  await expect(page.getByTestId('student-heatmap-key')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('stage lines encode adjacent changes, preserve missing gaps and show a single-record student', async ({
  page,
}) => {
  const geometrySkill = DOMAIN_DEFINITIONS.find((domain) => domain.id === 'geometry')!.skillIds[0]!;
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-student-stages',
        skillNames: { 5: 'Number Line', 47: 'Fraction Conversion' },
        columns: [
          'order',
          'classId',
          'student',
          'problem',
          'correct',
          'action',
          'hints',
          'attempts',
          'skills',
        ],
        rows: [
          [1, 101, 1, 61117, 0, 0, 0, 1, [5]],
          [2, 101, 1, 70001, 1, 0, 0, 1, [47]],
          [3, 101, 1, 70002, 1, 0, 0, 1, [5]],
          [4, 101, 1, 70003, 1, 0, 0, 1, [47]],
          [5, 101, 1, 70004, 0, 0, 0, 1, [5]],
          [6, 101, 1, 70005, 1, 0, 0, 1, [geometrySkill]],
          [7, 101, 1, 70006, 0, 0, 0, 1, [5]],
          [8, 101, 1, 70007, 0, 0, 0, 1, [47]],
          [9, 101, 2, 61117, 0, 0, 0, 1, [5]],
        ],
      },
    }),
  );
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('2 人作答');
  await inspectStudent(page, 1);
  await expect(page.getByTestId('parallel-coordinates')).toBeVisible();
  await expect(page.getByTestId('stage-range')).toHaveCount(4);
  const numberSegments = page.locator('[data-testid="stage-segment"][data-domain-id="number"]');
  expect(
    await numberSegments.evaluateAll((items) =>
      items.map((item) => ({
        from: item.getAttribute('data-from-stage'),
        to: item.getAttribute('data-to-stage'),
        direction: item.getAttribute('data-direction'),
        color: item.getAttribute('stroke'),
      })),
    ),
  ).toEqual([
    { from: '0', to: '1', direction: 'up', color: '#16804a' },
    { from: '1', to: '2', direction: 'down', color: '#b83a32' },
    { from: '2', to: '3', direction: 'flat', color: '#7b838d' },
  ]);
  await expect(
    page.locator('[data-testid="stage-point"][data-domain-id="number"][data-stage-index="0"]'),
  ).toHaveAttribute('data-accuracy', '0');
  await expect(
    page.locator('[data-testid="stage-point"][data-domain-id="fraction"][data-stage-index="2"]'),
  ).toHaveCount(0);
  const fractionSegments = page.locator('[data-testid="stage-segment"][data-domain-id="fraction"]');
  await expect(fractionSegments).toHaveCount(1);
  await expect(fractionSegments).toHaveAttribute('data-from-stage', '0');
  await expect(fractionSegments).toHaveAttribute('data-to-stage', '1');
  await expect(
    page.locator('[data-testid="stage-segment"][data-domain-id="geometry"]'),
  ).toHaveCount(0);

  await assertDomainColumns(page);
  const empty = page.locator('[data-testid="stage-domain-column"][data-domain-id="algebra"]');
  await expect(empty).toHaveAttribute('data-observed', 'false');
  await expect(empty).toContainText(/无.*记录|暂无/);
  await expect(empty.getByTestId('stage-point')).toHaveCount(0);
  await expect(empty.getByTestId('stage-segment')).toHaveCount(0);
  const scroller = page.getByTestId('stage-domain-scroll');
  expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: '关闭记录', exact: true }).click();
  await scroller.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);

  const fraction = page.locator('[data-testid="stage-domain-column"][data-domain-id="fraction"]');
  const last = fraction.locator('[data-testid="stage-point"][data-stage-index="3"]');
  await last.focus();
  await page.keyboard.press('Enter');
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  const detail = page.getByTestId('stage-point-detail');
  await expect(detail).toContainText('分数与比例');
  await expect(detail).toContainText(/阶段\s*4/);
  await expect(detail).toContainText(/0\s*\/\s*1/);
  await expect(detail).toContainText('上一阶段无记录');
  await expect(page.getByTestId('stage-point')).toHaveCount(8);
  // A domain without points can still be reached to inspect its explicit empty state.
  await empty.scrollIntoViewIfNeeded();
  const emptyBounds = await empty.boundingBox();
  const scrollBounds = await scroller.boundingBox();
  if (!emptyBounds || !scrollBounds) throw new Error('Domain columns are not laid out');
  expect(emptyBounds.x).toBeGreaterThanOrEqual(scrollBounds.x - 1);
  expect(emptyBounds.x + emptyBounds.width).toBeLessThanOrEqual(
    scrollBounds.x + scrollBounds.width + 1,
  );
  await page.getByLabel('学习阶段数').selectOption('6');
  await expect(page.getByTestId('stage-range')).toHaveCount(6);

  await inspectStudent(page, 2);
  await expect(page.getByTestId('stage-range')).toHaveCount(1);
  await assertDomainColumns(page);
  await expect(
    page.locator('[data-testid="stage-domain-column"][data-domain-id="fraction"]'),
  ).toHaveAttribute('data-observed', 'false');
  await expect(page.getByTestId('stage-range')).toHaveAttribute('data-total', '1');
  await expect(page.getByTestId('stage-point')).toHaveCount(1);
  await expect(page.getByTestId('stage-point')).toHaveAttribute('data-accuracy', '0');
  await expect(page.getByTestId('stage-segment')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toHaveValue('6');
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
  await page.getByRole('button', { name: '重置筛选', exact: true }).click();
  await expect(page.getByTestId('parallel-coordinates')).toBeVisible();
  await expect(page.getByTestId('student-stage-chart')).toBeVisible();
  await expect(page.locator('.stage-empty')).toBeVisible();
  await expect(page.getByTestId('stage-range')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
});
