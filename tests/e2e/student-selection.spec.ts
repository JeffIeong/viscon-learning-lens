import { expect, test, type Locator } from '@playwright/test';

async function midpoint(line: Locator) {
  return line.evaluate((element) => {
    const path = element as SVGPathElement;
    const point = path.getPointAtLength(path.getTotalLength() / 2);
    const matrix = path.getScreenCTM();
    if (!matrix) throw new Error('Student line has no screen transform');
    const screen = new DOMPoint(point.x, point.y).matrixTransform(matrix);
    return { x: screen.x, y: screen.y };
  });
}

test('only the highlighted cohort and brush intersection allow student selection', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/data/demo.json', (route) =>
    route.fulfill({
      json: {
        schema: 1,
        scope: 'demo',
        version: 'ui-student-selection-gate',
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
        // Excluding the anchor gives separate vertical paths at 100%, 0%, 50%.
        // Student 3 answered the anchor correctly and is not in its error cohort.
        rows: [
          [1, 101, 1, 61117, 0, 0, 0, 1, [5]],
          [2, 101, 2, 61117, 0, 1, 1, 1, [5]],
          [3, 101, 3, 61117, 1, 0, 0, 1, [5]],
          [4, 101, 1, 70001, 1, 0, 0, 1, [5]],
          [5, 101, 1, 70002, 1, 0, 0, 1, [47]],
          [6, 101, 2, 70001, 0, 0, 0, 1, [5]],
          [7, 101, 2, 70002, 0, 0, 0, 1, [47]],
          [8, 101, 3, 70001, 1, 0, 0, 1, [5]],
          [9, 101, 3, 70003, 0, 0, 0, 1, [5]],
          [10, 101, 3, 70002, 1, 0, 0, 1, [47]],
          [11, 101, 3, 70004, 0, 0, 0, 1, [47]],
        ],
      },
    }),
  );
  await page.goto('/');
  await expect(page.getByTestId('selection-summary')).toContainText('3 人作答');
  const first = page.locator('[data-testid="student-line"][data-student-id="1"]');
  const second = page.locator('[data-testid="student-line"][data-student-id="2"]');
  const background = page.locator('[data-testid="student-line"][data-student-id="3"]');
  const legend = page.getByTestId('student-heatmap-key');
  await expect(first).toHaveAttribute('data-selectable', 'true');
  await expect(second).toHaveAttribute('data-selectable', 'true');
  await expect(background).toHaveAttribute('data-selectable', 'false');
  await expect(background).toHaveAttribute('aria-disabled', 'true');
  await expect(background).toHaveAttribute('tabindex', '-1');
  await expect(background).toHaveCSS('pointer-events', 'none');

  const opacity = await background.getAttribute('stroke-opacity');
  const inactivePoint = await midpoint(background);
  await page.mouse.move(inactivePoint.x, inactivePoint.y);
  await page.mouse.click(inactivePoint.x, inactivePoint.y);
  await expect(background).toHaveAttribute('stroke-opacity', opacity!);
  await expect(legend).toHaveCount(0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  for (const key of ['Enter', ' ']) await background.dispatchEvent('keydown', { key });
  await background.dispatchEvent('click');
  await expect(legend).toHaveCount(0);

  const activePoint = await midpoint(first);
  await page.mouse.click(activePoint.x, activePoint.y);
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(legend).toContainText('学生 1');
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(second).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(second).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(legend).toContainText('学生 2');

  // The brush contains only the non-cohort background line. Its brush match must
  // not make it selectable, and previously selected student 2 must become dim.
  const overlay = page.getByTestId('brush-number').locator('.overlay');
  const bounds = await overlay.boundingBox();
  if (!bounds) throw new Error('Number brush is missing');
  await page.mouse.move(bounds.x + bounds.width * 0.4, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.6, bounds.y + bounds.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(background).toHaveAttribute('data-brush-match', 'true');
  await expect(background).toHaveAttribute('data-selectable', 'false');
  await expect(first).toHaveAttribute('data-selectable', 'false');
  await expect(second).toHaveAttribute('data-selectable', 'false');
  await expect(second).toHaveCSS('pointer-events', 'none');
  expect(Number(await second.getAttribute('stroke-opacity'))).toBeLessThan(0.1);
  await expect(page.locator('[data-testid="student-line"][tabindex="0"]')).toHaveCount(0);
  await background.dispatchEvent('click');
  await expect(legend).toContainText('学生 2');

  await page.getByRole('button', { name: '清除刷选', exact: true }).click();
  await expect(first).toHaveAttribute('data-selectable', 'true');
  await expect(second).toHaveAttribute('data-selectable', 'true');
  await expect(background).toHaveAttribute('data-selectable', 'false');
  await first.focus();
  await page.keyboard.press('Space');
  await expect(legend).toContainText('学生 1');
  expect(errors).toEqual([]);
});
