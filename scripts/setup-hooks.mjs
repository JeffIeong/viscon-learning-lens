import { spawnSync } from 'node:child_process';

const current = spawnSync('git', ['config', '--get', 'core.hooksPath'], { encoding: 'utf8' });
const configured = current.stdout?.trim();
if (configured && configured !== '.githooks') {
  console.error(
    `Existing hooksPath is ${configured}; ask the maintainer to integrate these hooks instead of replacing it.`,
  );
  process.exit(1);
}
const result = spawnSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], {
  stdio: 'inherit',
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log('Installed .githooks: task-branch commits and no direct pushes to main.');
