// Builds the deck's page from slide-forge's own source files, unchanged, without its editor. Text files with fixed names only.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const FORGE = '../../slide-forge/src';
const read = (root, name) => readFileSync(join(root, FORGE, name), 'utf8');
export const css = (root) => (existsSync(join(root, 'src/style.css')) ? readFileSync(join(root, 'src/style.css'), 'utf8') : '');

/** `script` is what comes last in the body: a <script src> for the studio, the built code itself for a single file. */
export function page(root, script) {
  const style = ['deck.css', 'anim.css', 'engine.css', 'personality.css'].map((f) => `<style>${read(root, f)}</style>`).join('\n');
  const code = ['sg.js', 'anim.js', 'charts.js', 'engine.js', 'sections.js'].map((f) => `<script>${read(root, f).replaceAll('</script', '<\\/script')}</script>`).join('\n');
  return `<!doctype html>
<html lang="en" data-static>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Three slides on the tape</title>
${style}
<style id="studio-css">${css(root)}</style>
${code}
</head>
<body class="hide-docs">
<div class="deck" id="deck"></div>
<script type="application/json" id="deck-assets">{"icons":{},"images":{},"styles":""}</script>
${script}
</body>
</html>`;
}
