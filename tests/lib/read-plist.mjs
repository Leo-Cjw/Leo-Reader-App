import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

function parsePlistNode(node) {
  const tag = String(node?.tagName || '').toLowerCase();
  if (tag === 'dict') {
    const result = {};
    const children = [...node.children];
    for (let index = 0; index < children.length; index += 1) {
      if (String(children[index].tagName || '').toLowerCase() !== 'key') continue;
      const key = children[index].textContent || '';
      const valueNode = children[index + 1];
      if (!valueNode) break;
      result[key] = parsePlistNode(valueNode);
      index += 1;
    }
    return result;
  }
  if (tag === 'array') return [...node.children].map((child) => parsePlistNode(child));
  if (tag === 'string') return node.textContent || '';
  if (tag === 'integer') return Number.parseInt(node.textContent || '0', 10);
  if (tag === 'real') return Number.parseFloat(node.textContent || '0');
  if (tag === 'true') return true;
  if (tag === 'false') return false;
  return node?.textContent || '';
}

export function readPlistSync(plistPath) {
  if (process.platform === 'darwin') {
    return JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plistPath], { encoding: 'utf8' }));
  }
  const xml = readFileSync(plistPath, 'utf8');
  const { document } = parseHTML(xml);
  const plistRoot = document.querySelector('plist');
  const rootValue = plistRoot?.children?.[0];
  if (!rootValue) throw new Error(`Invalid XML plist: ${plistPath}`);
  return parsePlistNode(rootValue);
}
