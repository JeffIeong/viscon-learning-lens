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
  await expect(page.getByTestId('selection-summary')).toContainText('56 人未独立首答正确');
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
  const classOrder = () =>
    classes.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-class-id')),
    );
  await expect.poll(classOrder).toEqual(['12438', '12542', '13804', '12340', '13241']);
  await page.getByLabel('班级柱状图指标').selectOption('rate');
  await expect.poll(classOrder).toEqual(['12542', '13241', '12340', '13804', '12438']);

  const class12438 = page.locator('[data-testid="class-bar"][data-class-id="12438"]');
  const candidateHeading = page.locator('.parallel-panel .panel-heading');
  await class12438.focus();
  await page.keyboard.press('Enter');
  await expect(class12438).toHaveAttribute('aria-pressed', 'true');
  await expect(class12438).toBeFocused();
  await expect(candidateHeading).toContainText('当前候选 22 人');
  await page.keyboard.press('Space');
  await expect(class12438).toHaveAttribute('aria-pressed', 'false');
  await expect(class12438).toBeFocused();
  await expect(candidateHeading).toContainText('当前候选 56 人');

  await class12438.click();
  await expect(candidateHeading).toContainText('当前候选 22 人');
  await expect(page.getByLabel('选择学生查看明细').locator('option')).toHaveCount(23);
  await page.locator('.student-inspector summary').click();
  await page.getByLabel('选择学生查看明细').selectOption({ index: 1 });
  await expect(page.locator('.detail-heading')).toContainText('班级');
  await expect(page.getByTestId('student-line')).toHaveCount(363);
  expect(errors).toEqual([]);
});

test('a selected class bar can narrow its highlighted students by first action', async ({
  page,
}) => {
  await page.goto('/');
  const summary = page.getByTestId('selection-summary');
  const candidates = page.getByLabel('选择学生查看明细').locator('option');
  const classBar = page.locator('[data-testid="class-bar"][data-class-id="12438"]');
  await expect(summary).toContainText('90 人作答');
  await classBar.click();
  await expect(candidates).toHaveCount(23);
  const firstWrong = page.getByRole('button', { name: '先答错 14 人' });
  const helpFirst = page.getByRole('button', { name: '先求助 8 人' });
  await firstWrong.click();
  await expect(candidates).toHaveCount(15);
  await expect(candidates.nth(1)).toHaveAttribute('value', '77955');
  await helpFirst.click();
  await expect(candidates).toHaveCount(9);
  await expect(candidates.nth(1)).toHaveAttribute('value', '77970');
  await expect(page.locator('[data-testid="student-line"][data-highlighted="true"]')).toHaveCount(
    8,
  );
  await expect(summary).toContainText('90 人作答');
  await page.getByRole('main').screenshot({ path: 'test-results/first-action-comparison.png' });
  await helpFirst.press('Enter');
  await expect(candidates).toHaveCount(23);
  await expect(classBar).toHaveAttribute('aria-pressed', 'true');
});

test('a complete behavior path links five students while keeping both comparison groups fixed', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-testid="class-bar"][data-class-id="12438"]').click();
  const paths = page.getByTestId('behavior-path');
  await expect(paths).toHaveCount(8);
  expect(
    await paths.evaluateAll((items) =>
      items.reduce((sum, item) => sum + Number(item.getAttribute('data-count')), 0),
    ),
  ).toBe(22);
  const repeatedHelp = page.locator(
    '[data-testid="behavior-path"][data-path-id="helpFirst:0-1:helpFirst"]',
  );
  await expect(repeatedHelp).toHaveAttribute('data-count', '5');
  await repeatedHelp.focus();
  await page.keyboard.press('Enter');
  await expect(repeatedHelp).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 5 人');
  const highlighted = page.locator('[data-testid="student-line"][data-highlighted="true"]');
  await expect(highlighted).toHaveCount(5);
  expect(
    await highlighted.evaluateAll((items) =>
      items.map((item) => Number(item.getAttribute('data-student-id'))).sort((a, b) => a - b),
    ),
  ).toEqual([77970, 78890, 78897, 78955, 79220]);
  for (const [group, count] of [
    ['firstWrong', '14'],
    ['helpFirst', '8'],
  ]) {
    const summaries = page.locator(`[data-testid="cohort-summary"][data-group-id="${group}"]`);
    await expect(summaries).toHaveCount(4);
    for (const summary of await summaries.all()) {
      await expect(summary).toHaveAttribute('data-count', count);
    }
  }
  await expect(page.getByTestId('selection-summary')).toContainText('90 人作答');
  await expect(page.getByLabel('选择学生查看明细')).toBeHidden();
  await page.locator('.student-inspector summary').click();
  const student = page.getByLabel('选择学生查看明细');
  await expect(student.locator('option')).toHaveCount(6);
  await student.selectOption('77970');
  await expect(
    page.locator('[data-testid="student-line"][data-student-id="77970"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '清除行为路径', exact: true }).click();
  await expect(repeatedHelp).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 22 人');
  await repeatedHelp.focus();
  await page.keyboard.press('Space');
  await expect(repeatedHelp).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-testid="class-bar"][data-class-id="12542"]').click();
  await expect(page.locator('[data-testid="behavior-path"][aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 12 人');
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
  const scale = await page
    .getByRole('main')
    .evaluate(
      (element) => element.getBoundingClientRect().width / (element as HTMLElement).offsetWidth,
    );
  // SVG cell layouts retain their logical pixel widths as the entire dashboard scales.
  const largestError = Math.max(
    ...widths.map(({ rendered, declared }) => Math.abs(rendered - declared * scale)),
  );
  expect(largestError).toBeLessThan(0.01);
  await page.getByLabel('搜索题号').fill('999999999999');
  await expect(page.getByTestId('question-cell')).toHaveCount(0);
  await expect(page.getByTestId('selection-summary')).toContainText('点选一个题目');
  await page.getByRole('button', { name: '重置筛选' }).click();
  const domainButtons = page.getByTestId('question-heatmap').locator('button.domain-label');
  const numberDomain = domainButtons.getByText('数与运算', { exact: true });
  await numberDomain.click();
  await expect(domainButtons).toHaveCount(1);
  await expect(domainButtons.first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '显示全部领域' }).click();
  await expect(domainButtons).toHaveCount(8);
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
  await page.getByLabel('坐标设置', { exact: true }).click();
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
          [5, 100, 4, 70003, 1, 0, 0, 1, [47]],
          [6, 101, 3, 70004, 0, 0, 0, 1, [5]],
        ],
      },
    }),
  );
  await page.goto('/');
  await page.getByLabel('至少答题人数').fill('1');
  await page.getByLabel('搜索题号').fill('70001');
  await page.getByTestId('question-cell').first().click();
  await expect(page.getByTestId('selection-summary')).toContainText('0 人未独立首答正确');
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 0 人');
  const classes = page.getByTestId('class-bar');
  await expect(classes).toHaveCount(3);
  await expect(classes.first()).toHaveAttribute('data-wrong', '0');
  await page.getByLabel('班级柱状图指标').selectOption('rate');
  await expect(classes.first()).toContainText('0.0%');
  await expect(classes.last()).toHaveAttribute('data-class-id', '100');
  await expect(classes.last()).toContainText('未作答');
  // Removing the selected question leaves student 2 with no observed domains.
  const noObservation = page.locator('[data-testid="student-line"][data-student-id="2"]');
  expect(await noObservation.getAttribute('d')).toBeNull();
  await expect(page.locator('circle.isolated-point[data-student-id="2"]')).toHaveCount(0);
  // Student 4 still has one observed domain, with no invented zero-score segments.
  const sparsePath = page.locator('[data-testid="student-line"][data-student-id="4"]');
  const path = await sparsePath.getAttribute('d');
  expect(path).not.toMatch(/L/);
  const point = page.locator('circle.isolated-point[data-student-id="4"]');
  await expect(point).toHaveCount(1);
  // This zero-error question has no highlighted cohort. Background points and
  // even synthetic activation must not bypass the same selection gate as lines.
  await expect(point).toHaveAttribute('data-selectable', 'false');
  await expect(point).toHaveCSS('pointer-events', 'none');
  await expect(point).toHaveAttribute('aria-disabled', 'true');
  await point.dispatchEvent('click');
  await point.dispatchEvent('keydown', { key: 'Enter' });
  await point.dispatchEvent('keydown', { key: ' ' });
  await expect(page.getByTestId('student-heatmap-key')).toHaveCount(0);
  await expect(page.locator('[data-testid="student-line"][tabindex="0"]')).toHaveCount(0);
  // Clearing the question restores the unrestricted student view, in which the
  // same isolated observation can be selected without inventing missing scores.
  await page.getByRole('button', { name: '取消选题', exact: true }).click();
  await expect(point).toHaveAttribute('data-selectable', 'true');
  await point.click();
  await expect(page.locator('.detail-heading')).toContainText('1/1 题正确');
  await expect(page.getByLabel('选择学生查看明细')).toHaveValue('4');
  await expect(page.locator('.outside-selection')).toHaveCount(0);
  const detail = page.locator('.detail-table-wrap tbody td');
  await expect(detail.nth(0)).toHaveText('未作答');
  await expect(detail.nth(1)).toContainText('100.0%');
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

test('behavior paths retain students without a later same-skill question', async ({ page }) => {
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-missing-followup',
        skillNames: { 47: 'Conversion of Fraction Decimals Percents' },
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
          [1, 101, 1, 61117, 0, 1, 2, 1, [47]],
          [2, 101, 2, 61117, 0, 0, 0, 2, [47]],
          [3, 101, 1, 61100, 1, 0, 0, 1, [47]],
        ],
      },
    }),
  );
  await page.goto('/');
  await page.locator('[data-testid="class-bar"][data-class-id="101"]').click();
  await expect(page.getByTestId('behavior-path')).toHaveCount(2);
  const missing = page.locator(
    '[data-testid="behavior-path"][data-path-id="firstWrong:2:missing"]',
  );
  await expect(missing).toHaveAttribute('data-count', '1');
  await expect(missing).toHaveAttribute('aria-label', /无后续/);
  // Choose the exposed source end, since two ribbons cross at their bounding-box centres.
  await missing
    .locator('path')
    .first()
    .click({ position: { x: 4, y: 8 } });
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 1 人');
  const selected = page.locator('[data-testid="student-line"][data-highlighted="true"]');
  await expect(selected).toHaveCount(1);
  await expect(selected).toHaveAttribute('data-student-id', '2');
  expect(await selected.getAttribute('d')).toBeNull();
  await expect(page.getByTestId('selection-summary')).toContainText('2 人作答');
});

test('switching a question skill keeps paths, comparison groups and candidates in the same scope', async ({
  page,
}) => {
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-skill-scope',
        skillNames: { 47: 'Fraction Conversion', 49: 'Ordering Positive Decimals' },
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
          [1, 101, 1, 61117, 0, 0, 0, 2, [47]],
          [2, 101, 2, 61117, 0, 1, 1, 1, [49]],
          [3, 101, 1, 61100, 1, 0, 0, 1, [47]],
          [4, 101, 2, 61101, 1, 0, 0, 1, [49]],
        ],
      },
    }),
  );
  await page.goto('/');
  const skill = page.getByLabel('后续练习知识点');
  await expect(skill).toHaveValue('47');
  const classBar = page.locator('[data-testid="class-bar"][data-class-id="101"]');
  await classBar.click();
  const paths = page.getByTestId('behavior-path');
  const highlighted = page.locator('[data-testid="student-line"][data-highlighted="true"]');
  const candidates = page.getByLabel('选择学生查看明细').locator('option');
  await expect(paths).toHaveCount(1);
  await expect(paths.first()).toHaveAttribute('data-path-id', 'firstWrong:2:correct');
  await expect(paths.first()).toHaveAttribute('data-count', '1');
  await expect(highlighted).toHaveCount(1);
  await expect(highlighted).toHaveAttribute('data-student-id', '1');
  await expect(candidates).toHaveCount(2);
  await expect(candidates.nth(1)).toHaveAttribute('value', '1');
  await expect(
    page.locator('[data-testid="cohort-summary"][data-group-id="firstWrong"]'),
  ).toHaveAttribute('data-count', '1');
  await expect(
    page.locator('[data-testid="cohort-summary"][data-group-id="helpFirst"]'),
  ).toHaveAttribute('data-count', '0');
  await paths.first().focus();
  await page.keyboard.press('Enter');
  await expect(paths.first()).toHaveAttribute('aria-pressed', 'true');

  await skill.selectOption('49');
  await expect(paths).toHaveCount(1);
  await expect(paths.first()).toHaveAttribute('data-path-id', 'helpFirst:0-1:correct');
  await expect(paths.first()).toHaveAttribute('data-count', '1');
  await expect(paths.first()).toHaveAttribute('aria-pressed', 'false');
  await expect(highlighted).toHaveCount(1);
  await expect(highlighted).toHaveAttribute('data-student-id', '2');
  await expect(candidates).toHaveCount(2);
  await expect(candidates.nth(1)).toHaveAttribute('value', '2');
  await expect(
    page.locator('[data-testid="cohort-summary"][data-group-id="firstWrong"]'),
  ).toHaveAttribute('data-count', '0');
  await expect(
    page.locator('[data-testid="cohort-summary"][data-group-id="helpFirst"]'),
  ).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('selection-summary')).toContainText('2 人作答');
  await expect(classBar).toHaveAttribute('data-total', '2');
  await expect(classBar).toHaveAttribute('data-wrong', '2');
});

test('cancelling a question with no skill annotation clears its domain brush', async ({ page }) => {
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-unannotated-skill',
        skillNames: {},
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
          [1, 101, 1, 61117, 0, 0, 0, 2, []],
          [2, 101, 2, 61117, 0, 1, 1, 1, []],
          [3, 101, 1, 61100, 1, 0, 0, 1, []],
          [4, 101, 2, 61101, 0, 0, 0, 2, []],
        ],
      },
    }),
  );
  await page.goto('/');
  await expect(page.getByLabel('后续练习知识点')).toBeDisabled();
  const overlay = page.getByTestId('brush-missing').locator('.overlay');
  const bounds = await overlay.boundingBox();
  if (!bounds) throw new Error('Unannotated domain brush is missing');
  await page.mouse.move(bounds.x + bounds.width * 0.1, bounds.y + 4);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.6, bounds.y + 4, { steps: 8 });
  await page.mouse.up();
  const clearBrush = page.getByRole('button', { name: '清除刷选', exact: true });
  await expect(clearBrush).toBeEnabled();
  await expect(page.locator('.brush-ranges')).toContainText('未标注知识点');
  await page.getByRole('button', { name: '取消选题', exact: true }).click();
  await expect(page.getByTestId('selection-summary')).toContainText('点选一个题目');
  await expect(clearBrush).toBeDisabled();
  await expect(page.locator('.brush-ranges')).toHaveCount(0);
  await expect(page.locator('[data-testid="student-line"][data-brush-match="true"]')).toHaveCount(
    2,
  );
});

test('the entire 16:9 dashboard fits each viewport and keeps all four lower panels side by side', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByTestId('student-line')).toHaveCount(363);
  const frame = page.getByRole('main');
  for (const [width, height] of [
    [1600, 900],
    [1440, 1000],
    [900, 800],
    [600, 800],
    [320, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const bounds = await frame.boundingBox();
      const leftChart = await page.locator('.bar-panel').boundingBox();
      const flowChart = await page.locator('.flow-panel').boundingBox();
      const rightChart = await page.locator('.parallel-panel').boundingBox();
      const stageChart = await page.locator('.stage-panel').boundingBox();
      const footer = await page.locator('.data-footnote').boundingBox();
      if (!bounds || !leftChart || !flowChart || !rightChart || !stageChart || !footer)
        throw new Error('Dashboard not visible');
      expect(footer.y).toBeGreaterThanOrEqual(bounds.y);
      expect(footer.y + footer.height).toBeLessThanOrEqual(bounds.y + bounds.height + 0.1);
      expect(Math.abs(bounds.width - (bounds.height * 16) / 9)).toBeLessThan(1);
      expect(bounds.width).toBeGreaterThan(Math.min(width, (height * 16) / 9) * 0.9);
      expect(bounds.x).toBeGreaterThanOrEqual(-1);
      expect(bounds.y).toBeGreaterThanOrEqual(-1);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height + 1);
      expect(leftChart.x + leftChart.width).toBeLessThanOrEqual(flowChart.x + 1);
      expect(flowChart.x + flowChart.width).toBeLessThanOrEqual(rightChart.x + 1);
      expect(rightChart.x + rightChart.width).toBeLessThanOrEqual(stageChart.x + 1);
      expect(stageChart.x + stageChart.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
      expect(stageChart.y + stageChart.height).toBeLessThanOrEqual(footer.y + 1);
      expect(Math.abs(leftChart.y - flowChart.y)).toBeLessThan(1);
      expect(Math.abs(leftChart.y - rightChart.y)).toBeLessThan(1);
      expect(Math.abs(leftChart.y - stageChart.y)).toBeLessThan(1);
    }).toPass({ timeout: 4000 });
    await expect(page.getByTestId('question-heatmap')).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByTestId('class-error-chart')).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByTestId('parallel-coordinates')).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByTestId('student-stage-chart')).toBeInViewport({ ratio: 0.99 });
    if (width === 1440) await frame.screenshot({ path: 'test-results/desktop-dashboard.png' });
    if (width === 600) await page.screenshot({ path: 'test-results/side-panel-dashboard.png' });
  }
  const pageSize = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  expect(pageSize.width).toBeLessThanOrEqual(321);
  expect(pageSize.height).toBeLessThanOrEqual(845);
  const classPicker = page.locator('.class-picker summary');
  await classPicker.click();
  const menuBounds = await page.locator('.class-menu').evaluate((element) => {
    const { left, right } = element.getBoundingClientRect();
    return { left, right, viewport: window.innerWidth };
  });
  expect(menuBounds.left).toBeGreaterThanOrEqual(0);
  expect(menuBounds.right).toBeLessThanOrEqual(menuBounds.viewport + 1);
  await page.getByRole('checkbox', { name: '班 12340', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.class-menu')).toBeHidden();
  await expect(classPicker).toBeFocused();
  await classPicker.click();
  await page.getByRole('heading', { name: '题目与领域分析' }).click();
  await expect(page.locator('.class-menu')).toBeHidden();
  await page.screenshot({ path: 'test-results/mobile-dashboard.png', fullPage: true });
  await page.locator('[data-testid="class-bar"][data-class-id="12438"]').click();
  await page.getByRole('button', { name: '先求助 8 人' }).click();
  await expect(page.locator('.parallel-panel .panel-heading')).toContainText('当前候选 8 人');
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
