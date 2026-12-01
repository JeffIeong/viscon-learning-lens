import { test, expect } from '@playwright/test';

test('real question selection links unique-person class counts and student detail', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByTestId('dataset-stats')).toContainText('363');
  await page.getByLabel('搜索题号').fill('61117');
  const cell = page.locator('[data-testid="question-cell"][data-problem-id="61117"]').first();
  await cell.click();
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await expect(page.getByTestId('selection-summary')).toContainText('56 人错误');
  const classes = page.getByTestId('class-bar');
  await expect(classes).toHaveCount(5);
  const sums = await classes.evaluateAll((elements) =>
    elements.reduce(
      (sum, element) => ({
        wrong: sum.wrong + Number(element.getAttribute('data-wrong')),
        total: sum.total + Number(element.getAttribute('data-total')),
      }),
      { wrong: 0, total: 0 },
    ),
  );
  expect(sums).toEqual({ wrong: 56, total: 90 });
  await page.locator('[data-testid="class-bar"][data-class-id="12438"]').click();
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 22 人');
  await expect(page.getByLabel('选择学生查看明细').locator('option')).toHaveCount(23);
  await page.getByLabel('选择学生查看明细').selectOption({ index: 1 });
  await expect(page.locator('.detail-heading')).toContainText('班级');
  await expect(page.getByTestId('student-line')).toHaveCount(363);
  expect(errors).toEqual([]);
});

test('minimum cell width and empty filters preserve data semantics', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('question-cell').first()).toBeVisible();
  expect(
    await page
      .getByTestId('question-cell')
      .evaluateAll(
        (cells) => new Set(cells.map((cell) => cell.getAttribute('data-problem-id'))).size,
      ),
  ).toBe(6860);
  await page.getByLabel('至少答题人数').fill('1');
  const widths = await page.getByTestId('question-cell').evaluateAll((elements) =>
    elements.map((element) => ({
      declared: Number(element.getAttribute('width')),
      rendered: element.getBoundingClientRect().width,
    })),
  );
  expect(Math.min(...widths.map((width) => width.declared))).toBeGreaterThanOrEqual(2);
  // Browser coordinates use finite-precision floats, particularly far along a wide SVG.
  expect(Math.min(...widths.map((width) => width.rendered))).toBeGreaterThanOrEqual(2 - 0.001);
  await page.getByLabel('搜索题号').fill('999999999999');
  await expect(page.getByTestId('question-cell')).toHaveCount(0);
  await expect(page.getByTestId('selection-summary')).toContainText('点选一个题目');
  await page.getByRole('button', { name: '重置筛选' }).click();
  await page.locator('.class-picker summary').click();
  await page.locator('.class-menu').getByRole('button', { name: '清空', exact: true }).click();
  await expect(page.getByTestId('question-cell')).toHaveCount(0);
  await expect(page.getByTestId('student-line')).toHaveCount(0);
  await page.locator('.class-menu').getByRole('button', { name: '全选', exact: true }).click();
  await expect(page.getByTestId('student-line')).toHaveCount(363);
});

test('domain brushing preserves its cohort through question selection and axis reordering', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('student-line')).toHaveCount(363);
  const overlay = page.getByTestId('brush-number').locator('.overlay');
  const bounds = await overlay.boundingBox();
  if (!bounds) throw new Error('Number domain brush is missing');
  await page.mouse.move(bounds.x + bounds.width * 0.1, bounds.y + 4);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + 4, { steps: 8 });
  await page.mouse.up();
  const matched = page.locator('[data-testid="student-line"][data-brush-match="true"]');
  await expect(page.locator('.brush-ranges')).toContainText('数与运算');
  const ids = await matched.evaluateAll((lines) =>
    lines.map((line) => line.getAttribute('data-student-id')).sort(),
  );
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.length).toBeLessThan(363);
  await page.getByLabel('搜索题号').fill('61117');
  await page.getByTestId('question-cell').first().click();
  await expect(page.getByTestId('brush-number').locator('.selection')).toBeVisible();
  await page.getByLabel('选择要调整顺序的领域').selectOption('number');
  await page.getByRole('button', { name: '领域轴下移' }).click();
  await expect(page.locator('.domain-axis').nth(1)).toHaveAttribute('data-domain-id', 'number');
  await expect(page.getByTestId('brush-number').locator('.selection')).toBeVisible();
  expect(
    await matched.evaluateAll((lines) =>
      lines.map((line) => line.getAttribute('data-student-id')).sort(),
    ),
  ).toEqual(ids);
  const cohortSize = await page
    .locator('[data-testid="student-line"][data-brush-match="true"][data-highlighted="true"]')
    .count();
  await expect(page.getByLabel('选择学生查看明细').locator('option')).toHaveCount(cohortSize + 1);
  await page.getByRole('button', { name: '清除刷选', exact: true }).click();
  await expect(matched).toHaveCount(363);
  await expect(page.getByLabel('选择学生查看明细').locator('option')).toHaveCount(57);
});

test('zero-error questions and missing domain scores remain distinct', async ({ page }) => {
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-edge-cases',
        skillNames: { 5: 'Number Line', 47: 'Conversion of Fraction Decimals Percents' },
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
          [1, 101, 1, 70001, 1, 0, 0, 1, [5]],
          [2, 102, 2, 70001, 1, 0, 0, 1, [5]],
          [3, 101, 3, 70002, 0, 0, 0, 1, [47]],
          [4, 101, 1, 70003, 1, 0, 0, 1, [47]],
        ],
      },
    }),
  );
  await page.goto('/');
  await page.getByLabel('至少答题人数').fill('1');
  await page.getByLabel('搜索题号').fill('70001');
  await page.getByTestId('question-cell').first().click();
  await expect(page.getByTestId('selection-summary')).toContainText('0 人错误');
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 0 人');
  await expect(page.getByTestId('class-bar')).toHaveCount(2);
  await expect(page.getByTestId('class-bar').first()).toHaveAttribute('data-wrong', '0');
  await page.getByLabel('班级柱状图指标').selectOption('rate');
  await expect(page.locator('.bar-scroll')).toContainText('0.0%');
  // One-domain student has one point, with no invented zero-score segments.
  const sparsePath = page.locator('[data-testid="student-line"][data-student-id="2"]');
  const path = await sparsePath.getAttribute('d');
  expect(path).not.toMatch(/L/);
  const point = page.locator('circle.isolated-point[data-student-id="2"]');
  await expect(point).toHaveCount(1);
  await point.click();
  await expect(page.locator('.detail-heading')).toContainText('1/1 题正确');
  await expect(page.getByLabel('选择学生查看明细')).toHaveValue('2');
  await expect(page.locator('.outside-selection')).toBeVisible();
  const detail = page.locator('.detail-table-wrap tbody td');
  await expect(detail.nth(0)).toContainText('100.0%');
  await expect(detail.nth(1)).toHaveText('未作答');
});

test('missing full dataset reports an error and returns to the real demo', async ({ page }) => {
  await page.route('**/data/full.json', (route) =>
    route.fulfill({ status: 404, body: 'Not found' }),
  );
  await page.goto('/?scope=full');
  await expect(page.getByRole('alert')).toContainText('HTTP 404');
  await page.getByRole('button', { name: '返回五班案例' }).click();
  await expect(page.getByTestId('dataset-stats')).toContainText('363');
  await expect(page.getByTestId('student-line')).toHaveCount(363);
});

test('desktop and narrow layout keep chart overflow local', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('student-line')).toHaveCount(363);
  await page.screenshot({ path: 'docs/vue-d3-dashboard.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByTestId('question-cell').first()).toBeVisible();
  const pageWidth = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(pageWidth.content).toBeLessThanOrEqual(pageWidth.viewport + 1);
  await page.screenshot({ path: 'test-results/mobile-dashboard.png', fullPage: true });
});

test('class changes invalidate a selected question below the participant threshold', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('题目 #61117');
  await page.getByLabel('至少答题人数').fill('80');
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await page.locator('.class-picker summary').click();
  await page.getByLabel('班 12340', { exact: true }).uncheck();
  await expect(page.getByTestId('selection-summary')).toContainText('点选一个题目');
  await expect(page.getByTestId('class-bar')).toHaveCount(0);
  await expect(page.locator('[data-testid="question-cell"][data-problem-id="61117"]')).toHaveCount(
    0,
  );
});
