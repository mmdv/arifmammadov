// Adds ?v=<hash of the file> to every local asset link, so browsers fetch a file again only when it changes.
// Runs before each commit (.githooks/pre-commit). By hand: node tools/version.mjs
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const site = 'https://arifmammadov.com/';
const types = 'css|js|woff2|webp|svg|png|jpg|ico|pdf';
const links = {
  html: new RegExp(`((?:href|src|content)="|"(?=${site}))([^"\\s?]+\\.(?:${types}))(?:\\?v=\\w+)?(")`, 'g'),
  css: new RegExp(`(url\\(["']?)([^"')?]+\\.(?:${types}))(?:\\?v=\\w+)?(["']?\\))`, 'g'),
  js: /((?:from\s*|import\s*\(?\s*)['"])(\.{1,2}\/[^'"?]+\.js)(?:\?v=\w+)?(['"])/g,
};
const versions = new Map();

// Files a file links to are done first, so a change deep down reaches the page
function version(file) {
  if (!versions.has(file)) {
    stamp(file);
    versions.set(file, createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8));
  }
  return versions.get(file);
}

function stamp(file) {
  const pattern = links[file.split('.').pop()];
  if (!pattern || file.endsWith('.min.js')) return;
  const before = readFileSync(file, 'utf8');
  const after = before.replace(pattern, (all, open, link, close) => {
    const path = link.startsWith(site) ? `/${link.slice(site.length)}` : link;
    if (/^(\w+:|\/\/)/.test(path)) return all; // another website
    const target = path.startsWith('/') ? join(root, path) : resolve(dirname(file), path);
    if (!existsSync(target)) throw new Error(`${relative(root, file)} links to a missing file: ${link}`);
    return `${open}${link}?v=${version(target)}${close}`;
  });
  if (after === before) return;
  writeFileSync(file, after);
  console.log(relative(root, file)); // the hook stages what is listed here
}

for (const name of readdirSync(root)) if (name.endsWith('.html')) stamp(join(root, name));
