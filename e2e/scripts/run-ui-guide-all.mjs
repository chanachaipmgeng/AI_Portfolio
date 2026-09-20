/**
 * Run capture then PDF export even if some screenshots fail.
 * Usage: npm run test:guide:all
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const node = process.execPath;

function run(script) {
  const r = spawnSync(node, [path.join(dir, script)], {
    stdio: 'inherit',
    env: process.env,
  });
  return r.status ?? 1;
}

const captureCode = run('capture-ui-guide.mjs');
const pdfCode = run('export-ui-guide-pdf.mjs');
process.exit(captureCode !== 0 || pdfCode !== 0 ? 1 : 0);
