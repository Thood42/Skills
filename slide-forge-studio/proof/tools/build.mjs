// One HTML file that presents without the studio: node tools/build.mjs -> dist/index.html
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { page } from './page.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = await build({ entryPoints: [join(root, 'src/main.js')], bundle: true, write: false, format: 'iife', charset: 'utf8', minify: true });
mkdirSync(join(root, 'dist'), { recursive: true });
const html = page(root, `<script>${out.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
writeFileSync(join(root, 'dist/index.html'), html);
console.log(`dist/index.html, ${Math.round(html.length / 1024)} KB`);
