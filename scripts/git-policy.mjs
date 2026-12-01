import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const taskBranchPattern = /^(feat|fix|docs|chore|refactor|test)\/[a-z0-9][a-z0-9._/-]*$/;

export function checkCommitBranch(branch) {
  if (!taskBranchPattern.test(branch)) {
    throw new Error(
      'Commit only on a task branch (feat/, fix/, docs/, chore/, refactor/, test/), never main or detached HEAD. Read AGENTS.md.',
    );
  }
}

export function checkPushRecords(input) {
  for (const line of input.trim().split('\n').filter(Boolean)) {
    const fields = line.trim().split(/\s+/);
    if (fields.length !== 4) throw new Error('Cannot parse Git push refs; refusing the push.');
    const remoteRef = fields[2];
    if (remoteRef === 'refs/heads/main') {
      throw new Error(
        'Direct pushes/deletion to main are forbidden. Push your task branch and use a reviewed GitHub PR.',
      );
    }
    if (remoteRef.startsWith('refs/heads/'))
      checkCommitBranch(remoteRef.slice('refs/heads/'.length));
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv[2] === 'commit') {
      const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
      checkCommitBranch(branch);
    } else if (process.argv[2] === 'push') {
      checkPushRecords(readFileSync(0, 'utf8'));
    } else throw new Error('Usage: node scripts/git-policy.mjs commit|push');
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
