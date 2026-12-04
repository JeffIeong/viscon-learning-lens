import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
  await page.getByLabel('测试学生', { exact: true }).selectOption(String(studentId));
  await expect(page.locator('.stage-toolbar')).toContainText(String(studentId));
}

async function openStageHarness(page: Page) {
  const modulePath = fileURLToPath(
    new URL('./fixtures/student-stage-harness.ts', import.meta.url),
  ).replaceAll('\\', '/');
  await page.route('**/__tests__/student-stage', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Student stage component test</title>
        <style>
          :root { font: 14px Arial, sans-serif; --muted: #596773; --control-strong: #243746; }
          * { box-sizing: border-box; }
          body { margin: 0; padding: 16px; }
          .fixture-panel { max-width: 740px; padding: 12px; border: 1px solid #dce2e7; }
          .fixture-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
        </style></head><body><div id="app"></div>
        <script type="module" src="/@fs/${modulePath}"></script></body></html>`,
    }),
  );
  await page.goto('/__tests__/student-stage');
  await expect(page.getByTestId('student-stage-chart')).toBeVisible();
}

type Metric = 'change' | 'accuracy';
async function assertRealStages(
  page: Page,
  studentId: number,
  count: number,
  metric: Metric = 'change',
) {
  const records = firstEncounters(studentId);
  const boundaries = Array.from({ length: count + 1 }, (_, index) =>
    Math.floor((index * records.length) / count),
  );
  await expect(page.getByTestId('stage-range')).toHaveCount(count);
  const ranges = await page.getByTestId('stage-range').evaluateAll((items) =>
    items.map((item) => ({
      index: Number(item.getAttribute('data-stage-index')),
      start: Number(item.getAttribute('data-start-ordinal')),
      end: Number(item.getAttribute('data-end-ordinal')),
      total: Number(item.getAttribute('data-total')),
    })),
  );
  expect(ranges).toEqual(
    boundaries.slice(0, -1).map((start, index) => ({
      index,
      start: start + 1,
      end: boundaries[index + 1],
      total: boundaries[index + 1]! - start,
    })),
  );
  expect(ranges.reduce((sum, stage) => sum + stage.total, 0)).toBe(records.length);
  const scores = DOMAIN_DEFINITIONS.flatMap((domain) =>
    boundaries.slice(0, -1).map((start, index) => {
      const rows = records
        .slice(start, boundaries[index + 1])
        .filter((row) => domainsForRow(row).includes(domain.id));
      const correct = rows.reduce((sum, row) => sum + row[4], 0);
      return {
        domain: domain.id,
        index,
        total: rows.length,
        correct,
        accuracy: rows.length ? correct / rows.length : null,
      };
    }),
  );
  const expected = scores.map((score) => {
    const previous = scores.find(
      (other) => other.domain === score.domain && other.index === score.index - 1,
    );
    const status =
      score.accuracy === null
        ? 'no-record'
        : metric === 'accuracy'
          ? 'observed'
          : score.index === 0
            ? 'baseline'
            : previous?.accuracy == null
              ? 'no-previous'
              : 'observed';
    const value =
      status !== 'observed'
        ? null
        : metric === 'accuracy'
          ? score.accuracy! * 100
          : (score.accuracy! - previous!.accuracy!) * 100;
    return { ...score, status, value };
  });
  await expect(page.getByTestId('horizon-cell')).toHaveCount(count * DOMAIN_DEFINITIONS.length);
  const actual = await page.getByTestId('horizon-cell').evaluateAll((items) =>
    items.map((item) => {
      const accuracy = item.getAttribute('data-accuracy');
      const value = item.getAttribute('data-value');
      return {
        domain: item.getAttribute('data-domain-id')!,
        index: Number(item.getAttribute('data-stage-index')),
        total: Number(item.getAttribute('data-total')),
        correct: Number(item.getAttribute('data-correct')),
        accuracy: accuracy === null ? null : Number(accuracy),
        value: value === null ? null : Number(value),
        status: item.getAttribute('data-status'),
      };
    }),
  );
  const order = (a: { domain: string; index: number }, b: { domain: string; index: number }) =>
    a.domain.localeCompare(b.domain) || a.index - b.index;
  actual.sort(order);
  expected.sort(order);
  for (const [index, cell] of actual.entries()) {
    const wanted = expected[index]!;
    expect({ ...cell, accuracy: undefined, value: undefined }).toEqual({
      ...wanted,
      accuracy: undefined,
      value: undefined,
    });
    if (wanted.accuracy === null) expect(cell.accuracy).toBeNull();
    else expect(cell.accuracy).toBeCloseTo(wanted.accuracy, 10);
    if (wanted.value === null) expect(cell.value).toBeNull();
    else expect(cell.value).toBeCloseTo(wanted.value, 8);
  }
}

async function assertDomainRows(page: Page, count: number) {
  const rows = page.getByTestId('horizon-row');
  await expect(rows).toHaveCount(DOMAIN_DEFINITIONS.length);
  const layout = await rows.evaluateAll((items) =>
    items.map((item) => ({
      domain: item.getAttribute('data-domain-id'),
      cells: [...item.querySelectorAll('[data-testid="horizon-cell"]')].map((cell) => {
        const bounds = cell.getBoundingClientRect();
        return {
          domain: cell.getAttribute('data-domain-id'),
          index: Number(cell.getAttribute('data-stage-index')),
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
          bottom: bounds.bottom,
        };
      }),
    })),
  );
  expect(layout.map((row) => row.domain)).toEqual(DOMAIN_DEFINITIONS.map((domain) => domain.id));
  for (const [rowIndex, row] of layout.entries()) {
    expect(row.cells).toHaveLength(count);
    expect(row.cells.map((cell) => cell.index)).toEqual(
      Array.from({ length: count }, (_, index) => index),
    );
    for (const [index, cell] of row.cells.entries()) {
      expect(cell.domain).toBe(row.domain);
      expect(Math.abs(cell.left - layout[0]!.cells[index]!.left)).toBeLessThan(1);
      expect(Math.abs(cell.right - layout[0]!.cells[index]!.right)).toBeLessThan(1);
      expect(Math.abs(cell.top - row.cells[0]!.top)).toBeLessThan(1);
      if (index > 0) expect(cell.left).toBeGreaterThanOrEqual(row.cells[index - 1]!.right - 1);
      if (rowIndex > 0)
        expect(cell.top).toBeGreaterThanOrEqual(layout[rowIndex - 1]!.cells[index]!.bottom - 1);
    }
  }
  const bounds = await page.getByTestId('student-stage-chart').boundingBox();
  if (!bounds) throw new Error('Stage chart missing');
  expect(layout[0]!.cells[0]!.left).toBeGreaterThanOrEqual(bounds.x);
  expect(layout[0]!.cells[count - 1]!.right).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
}

const cellLocator = (page: Page, domain: string, index: number) =>
  page.locator(
    `[data-testid="horizon-cell"][data-domain-id="${domain}"][data-stage-index="${index}"]`,
  );

// Probe the rendered SVG areas at an actual stage's center. This is independent
// of the production band helper and checks folding rather than only attributes.
async function filledBands(page: Page, domain: string, index: number, heightFraction: number) {
  return cellLocator(page, domain, index).evaluate((cell, fraction) => {
    const bounds = cell.getBoundingClientRect();
    const screenPoint = new DOMPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height * fraction,
    );
    return [
      ...cell
        .closest('[data-testid="horizon-row"]')!
        .querySelectorAll<SVGPathElement>('[data-testid="horizon-layer"]'),
    ]
      .filter((path) => {
        const matrix = path.getScreenCTM();
        return matrix !== null && path.isPointInFill(screenPoint.matrixTransform(matrix.inverse()));
      })
      .map((path) => ({
        sign: path.getAttribute('data-sign'),
        band: Number(path.getAttribute('data-band-index')),
      }));
  }, heightFraction);
}

test('retained horizon component shares stage boundaries and updates from controlled inputs', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openStageHarness(page);
  const stages = page.getByTestId('student-stage-chart');
  await expect(stages.locator('.stage-empty')).toBeVisible();
  await expect(page.getByTestId('stage-range')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();

  await inspectStudent(page, 77970);
  await expect(stages.locator('.stage-empty')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toHaveValue('4');
  expect(firstEncounters(77970)).toHaveLength(139);
  expect(firstEncounters(77970).some((row) => row[3] === 61117)).toBe(true);
  await assertRealStages(page, 77970, 4);
  await assertDomainRows(page, 4);
  await expect(page.getByLabel('阶段指标')).toHaveValue('change');
  await page.getByLabel('阶段指标').selectOption('accuracy');
  await assertRealStages(page, 77970, 4, 'accuracy');
  await page.getByLabel('阶段指标').selectOption('change');
  await assertRealStages(page, 77970, 4);
  await expect(page.getByTestId('stage-range')).toHaveCount(4);

  await page.getByLabel('学习阶段数').selectOption('6');
  await expect(page.getByTestId('stage-range')).toHaveCount(6);
  await assertRealStages(page, 77970, 6);
  await assertDomainRows(page, 6);

  await page.setViewportSize({ width: 420, height: 600 });
  await expect
    .poll(async () => {
      const panel = await page.locator('.fixture-panel').boundingBox();
      const chart = await stages.boundingBox();
      return (
        !!panel &&
        !!chart &&
        chart.x >= panel.x &&
        chart.x + chart.width <= panel.x + panel.width + 1 &&
        chart.y + chart.height <= panel.y + panel.height + 1
      );
    })
    .toBe(true);
  await assertDomainRows(page, 6);
  await assertRealStages(page, 77970, 6);
  await inspectStudent(page, 77955);
  await assertRealStages(page, 77955, 6);
  expect(
    await page
      .getByTestId('horizon-row')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-domain-id'))),
  ).toEqual(DOMAIN_DEFINITIONS.map((domain) => domain.id));

  // Keep the student selected while removing their class scope: missing data
  // must produce an empty state, not a fabricated zero-accuracy trajectory.
  await page.getByRole('button', { name: '清空测试班级', exact: true }).click();
  await expect(stages).toBeVisible();
  await expect(stages.locator('.stage-empty')).toContainText('当前班级范围内没有该生的作答记录');
  await expect(page.getByTestId('stage-range')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('horizon folds signed bands and distinguishes zero, baseline and missing stages', async ({
  page,
}) => {
  const geometrySkill = DOMAIN_DEFINITIONS.find((domain) => domain.id === 'geometry')!.skillIds[0]!;
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-student-horizon',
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
          ...Array.from({ length: 32 }, (_, index) => {
            const stage = Math.floor(index / 8);
            const position = index % 8;
            const correct = stage === 1 ? position < 2 : position === 1;
            return [
              100 + index,
              101,
              3,
              index === 0 ? 61117 : 80000 + index,
              Number(correct),
              0,
              0,
              1,
              [5],
            ];
          }),
        ],
      },
    }),
  );
  await openStageHarness(page);
  await inspectStudent(page, 1);
  await expect(page.getByTestId('stage-range')).toHaveCount(4);
  await expect(page.getByLabel('阶段指标')).toHaveValue('change');
  await assertDomainRows(page, 4);
  const baseline = cellLocator(page, 'number', 0);
  await expect(baseline).toHaveAttribute('data-status', 'baseline');
  await expect(baseline).toHaveAttribute('data-accuracy', '0');
  await expect(baseline).not.toHaveAttribute('data-value');
  await expect(cellLocator(page, 'number', 1)).toHaveAttribute('data-value', '100');
  await expect(cellLocator(page, 'number', 2)).toHaveAttribute('data-value', '-100');
  await expect(cellLocator(page, 'number', 3)).toHaveAttribute('data-value', '0');
  await expect(cellLocator(page, 'number', 3)).toHaveAttribute('data-status', 'observed');
  await expect(cellLocator(page, 'fraction', 2)).toHaveAttribute('data-status', 'no-record');
  await expect(cellLocator(page, 'fraction', 2)).not.toHaveAttribute('data-accuracy');
  await expect(cellLocator(page, 'fraction', 3)).toHaveAttribute('data-status', 'no-previous');
  await expect(cellLocator(page, 'fraction', 3)).toHaveAttribute('data-accuracy', '0');
  await expect(cellLocator(page, 'fraction', 3)).not.toHaveAttribute('data-value');
  expect(await filledBands(page, 'number', 0, 0.5)).toEqual([]);
  expect(await filledBands(page, 'number', 1, 0.5)).toEqual(
    [0, 1, 2, 3].map((band) => ({ sign: 'positive', band })),
  );
  expect(await filledBands(page, 'number', 2, 0.5)).toEqual(
    [0, 1, 2, 3].map((band) => ({ sign: 'negative', band })),
  );
  expect(await filledBands(page, 'number', 3, 0.5)).toEqual([]);
  expect(await filledBands(page, 'fraction', 2, 0.5)).toEqual([]);
  expect(await filledBands(page, 'fraction', 3, 0.5)).toEqual([]);
  const paints = await page
    .locator('[data-testid="horizon-row"][data-domain-id="number"] [data-testid="horizon-layer"]')
    .evaluateAll((paths) =>
      paths.map((path) => ({
        sign: path.getAttribute('data-sign'),
        band: Number(path.getAttribute('data-band-index')),
        rgb: getComputedStyle(path)
          .fill.match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number),
      })),
    );
  for (const sign of ['positive', 'negative']) {
    const colors = paints.filter((paint) => paint.sign === sign).sort((a, b) => a.band - b.band);
    expect(colors.map((paint) => paint.band)).toEqual([0, 1, 2, 3]);
    const lightness = colors.map(
      ({ rgb }) => 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!,
    );
    for (const [index, color] of colors.entries()) {
      if (sign === 'positive') expect(color.rgb[1]).toBeGreaterThan(color.rgb[0]!);
      else expect(color.rgb[0]).toBeGreaterThan(color.rgb[1]!);
      if (index > 0) expect(lightness[index]).toBeLessThan(lightness[index - 1]!);
    }
  }

  const detail = page.getByTestId('stage-point-detail');
  await cellLocator(page, 'fraction', 3).focus();
  await page.keyboard.press('Enter');
  await expect(cellLocator(page, 'fraction', 3)).toHaveAttribute('aria-pressed', 'true');
  await expect(detail).toContainText('分数与比例');
  await expect(detail).toContainText(/0\s*\/\s*1/);
  await expect(detail).toContainText('上一阶段无记录');
  await cellLocator(page, 'algebra', 2).focus();
  await expect(detail).toContainText(/无.*记录/);
  await baseline.focus();
  await expect(detail).toContainText(/基线|首个阶段/);
  await expect(detail).toContainText(/0\s*\/\s*1/);

  await page.getByLabel('阶段指标').selectOption('accuracy');
  await expect(baseline).toHaveAttribute('data-status', 'observed');
  await expect(baseline).toHaveAttribute('data-value', '0');
  await expect(cellLocator(page, 'fraction', 3)).toHaveAttribute('data-status', 'observed');
  await expect(cellLocator(page, 'fraction', 3)).toHaveAttribute('data-value', '0');
  await expect(cellLocator(page, 'fraction', 2)).toHaveAttribute('data-status', 'no-record');
  expect(await filledBands(page, 'fraction', 2, 0.5)).toEqual([]);
  await assertDomainRows(page, 4);

  await page.getByLabel('阶段指标').selectOption('change');
  await inspectStudent(page, 3);
  await expect(cellLocator(page, 'number', 1)).toHaveAttribute('data-value', '12.5');
  await expect(cellLocator(page, 'number', 2)).toHaveAttribute('data-value', '-12.5');
  // A half-band change occupies the lower half of a folded 25pp row, without
  // inventing a darker/higher band. Positive and negative changes use equal area.
  expect(await filledBands(page, 'number', 1, 0.75)).toEqual([{ sign: 'positive', band: 0 }]);
  expect(await filledBands(page, 'number', 1, 0.25)).toEqual([]);
  expect(await filledBands(page, 'number', 2, 0.75)).toEqual([{ sign: 'negative', band: 0 }]);
  expect(await filledBands(page, 'number', 2, 0.25)).toEqual([]);
  await cellLocator(page, 'number', 1).focus();
  await expect(detail).toContainText('12.5');
  await expect(detail).toContainText(/百分点/);

  await page.getByLabel('学习阶段数').selectOption('6');
  await expect(page.getByTestId('stage-range')).toHaveCount(6);
  await inspectStudent(page, 2);
  await expect(page.getByTestId('stage-range')).toHaveCount(1);
  await assertDomainRows(page, 1);
  await expect(page.getByTestId('stage-range')).toHaveAttribute('data-total', '1');
  await expect(cellLocator(page, 'number', 0)).toHaveAttribute('data-status', 'baseline');
  await expect(cellLocator(page, 'number', 0)).not.toHaveAttribute('data-value');
  expect(await filledBands(page, 'number', 0, 0.5)).toEqual([]);
  await expect(page.getByLabel('学习阶段数')).toHaveValue('6');
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
  await page.getByRole('button', { name: '重置测试筛选', exact: true }).click();
  await expect(page.getByTestId('student-stage-chart')).toBeVisible();
  await expect(page.locator('.stage-empty')).toBeVisible();
  await expect(page.getByTestId('stage-range')).toHaveCount(0);
  await expect(page.getByLabel('学习阶段数')).toBeDisabled();
});
