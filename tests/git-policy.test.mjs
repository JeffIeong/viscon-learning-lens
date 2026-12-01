import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCommitBranch, checkPushRecords } from '../scripts/git-policy.mjs';

test('only task branches accept commits', () => {
  for (const branch of [
    'feat/heatmap',
    'fix/class-count',
    'docs/onboarding',
    'chore/setup',
    'refactor/data',
    'test/brush',
  ]) {
    assert.doesNotThrow(() => checkCommitBranch(branch));
  }
  for (const branch of ['main', '', 'release', 'feature-without-prefix']) {
    assert.throws(() => checkCommitBranch(branch));
  }
});

test('remote destination main is blocked even through HEAD or another branch', () => {
  for (const local of ['HEAD', 'refs/heads/feat/work', '(delete)']) {
    assert.throws(() =>
      checkPushRecords(`${local} ${'1'.repeat(40)} refs/heads/main ${'2'.repeat(40)}\n`),
    );
  }
});

test('task push and up-to-date no-op succeed; malformed refs fail closed', () => {
  assert.doesNotThrow(() =>
    checkPushRecords(
      `refs/heads/feat/work ${'1'.repeat(40)} refs/heads/feat/work ${'0'.repeat(40)}\n`,
    ),
  );
  assert.doesNotThrow(() => checkPushRecords(''));
  assert.throws(() => checkPushRecords('unexpected-input'));
});
