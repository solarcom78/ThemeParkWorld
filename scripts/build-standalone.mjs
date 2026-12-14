import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const distDir = path.join(root, 'dist');
const assetsDir = path.join(distDir, 'assets');
const files = fs.readdirSync(assetsDir);

const cssFile = files.find((f) => f.endsWith('.css'));
const jsFile = files.find((f) => f.endsWith('.js'));
if (!cssFile || !jsFile) {
  throw new Error('Missing built CSS/JS assets in dist/assets. Run `npm run build` first.');
}

const css = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
const jsSrc = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');

// Convert ES module bundle into a classic IIFE so it runs cleanly on file:// without CORS errors
const iife = esbuild
  .transformSync(jsSrc, { format: 'iife', minify: true })
  .code.replace(/<\/script>/gi, '<\\/script>');

// Validate syntax before writing
new Function(iife);

let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
// IMPORTANT: Use arrow functions in String.replace so `$&` / `$$` in CSS/JS are NEVER interpreted!
html = html.replace(
  /<link[^>]+rel="stylesheet"[^>]+href="\/assets\/[^"]+\.css"[^>]*>/,
  () => `<style>\n${css}\n</style>`
);
html = html.replace(/<script[^>]+src="\/assets\/[^"]+\.js"[^>]*><\/script>/, () => '');
html = html.replace(/<\/body>/i, () => `    <script>\n${iife}\n    </script>\n  </body>`);

const outPath = path.join(root, 'ThemeParkWorld.html');
fs.writeFileSync(outPath, html, 'utf8');

const docsDir = path.join(root, 'docs');
fs.mkdirSync(docsDir, { recursive: true });
const docsOutPath = path.join(docsDir, 'index.html');
fs.writeFileSync(docsOutPath, html, 'utf8');

// Verify extracted script parses cleanly with zero corruption
const verifyHtml = fs.readFileSync(outPath, 'utf8');
const match = verifyHtml.match(/<script>\n([\s\S]*?)\n    <\/script>/);
if (!match) {
  throw new Error('Failed to locate inline <script> block in generated ThemeParkWorld.html');
}
new Function(match[1]);

console.log(
  `Built verified standalone HTML: ${outPath} & ${docsOutPath} (${fs.statSync(outPath).size} bytes)`
);
