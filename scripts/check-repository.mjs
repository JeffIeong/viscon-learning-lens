import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { checkCommitBranch } from './git-policy.mjs';

if (process.env.GITHUB_EVENT_NAME === 'pull_request')
  checkCommitBranch(process.env.GITHUB_HEAD_REF ?? '');
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
const forbidden =
  /(^|\/)(node_modules|dist|test-results|playwright-report|paper-originals)(\/|$)|^frontend\/public\/data\/|^web\/|^data\/full\.json$|(^|\/)skill_builder_data.*\.csv$|(^|\/)\.env(?:\..*)?$|\.(?:pem|key|p12|pfx|docx)$/i;
const required = [
  'AGENTS.md',
  'CONTRIBUTING.md',
  '.githooks/pre-commit',
  '.githooks/pre-push',
  'data/demo.json',
  'data/skill-catalog.json',
  'docs/data-contract.md',
  'docs/repository-governance.md',
];
const problems = [];
for (const file of required)
  if (!files.includes(file) || !existsSync(file))
    problems.push(`Required tracked file is missing: ${file}`);
for (const file of files) {
  if (forbidden.test(file) && !file.endsWith('/.env.example') && file !== '.env.example')
    problems.push(`Do not track local/private/legacy artifact: ${file}`);
  if (existsSync(file) && statSync(file).size > 10 * 1024 * 1024)
    problems.push(`File exceeds 10 MiB; review data packaging: ${file}`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log(`Repository policy passed (${files.length} tracked files).`);
