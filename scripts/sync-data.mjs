import { copyFile, mkdir, access, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const destination = new URL('frontend/public/data/', root);
await mkdir(destination, { recursive: true });
const available = [];
for (const scope of ['demo', 'full']) {
  const source = new URL(`data/${scope}.json`, root);
  const target = new URL(`${scope}.json`, destination);
  try {
    await access(source);
  } catch {
    if (scope === 'demo')
      throw new Error('Missing data/demo.json. Run python build_data.py --demo.');
    // Remove only this generated file so an old local full dataset is never silently reused.
    await rm(target, { force: true });
    continue;
  }
  await copyFile(source, target);
  available.push(scope);
}
await writeFile(new URL('manifest.json', destination), JSON.stringify({ available }));
console.log(`Data ready (${available.join(', ')}): ${fileURLToPath(destination)}`);
