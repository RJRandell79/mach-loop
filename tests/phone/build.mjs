/* Makes dist-single/cost-test.html: one file to open on a phone, which measures what each part of the picture costs */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..'),
  temporary = path.join(root, 'dist-single/cost');
execSync('npx vite build --mode test', {
  cwd: root,
  stdio: 'pipe',
  env: { ...process.env, SINGLE: '1', OUT_DIR: temporary },
});
const page = fs.readFileSync(path.join(temporary, 'index.html'), 'utf8'),
  script = fs.readFileSync(path.join(import.meta.dirname, 'cost.js'), 'utf8'),
  end = page.lastIndexOf('</body>');
fs.writeFileSync(
  path.join(root, 'dist-single/cost-test.html'),
  `${page.slice(0, end)}<script>\n${script}</script>\n${page.slice(end)}`,
);
fs.rmSync(temporary, { recursive: true });
console.log('dist-single/cost-test.html');
