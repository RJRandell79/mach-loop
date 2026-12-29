/* Makes two pages to open on a phone: dist-single/cost-test.html measures what each part of the picture costs, and
   dist-single/pace-test.html finds what makes frames late */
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
  end = page.lastIndexOf('</body>');
for (const name of ['cost', 'pace']) {
  const script = fs.readFileSync(path.join(import.meta.dirname, `${name}.js`), 'utf8');
  fs.writeFileSync(
    path.join(root, `dist-single/${name}-test.html`),
    `${page.slice(0, end)}<script>\n${script}</script>\n${page.slice(end)}`,
  );
  console.log(`dist-single/${name}-test.html`);
}
fs.rmSync(temporary, { recursive: true });
