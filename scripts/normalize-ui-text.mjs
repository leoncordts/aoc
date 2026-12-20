import fs from 'node:fs';
import path from 'node:path';

const files = [];
const walk = directory => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(target);
    else if (/\.(?:css|jsx|js)$/.test(entry.name)) files.push(target);
  }
};

walk('src');
let changed = 0;
let replacements = 0;

const clamp = (match, prefix, raw, unit) => {
  const value = Number(raw);
  if ((unit === 'rem' && value < 0.75) || (unit === 'px' && value < 12)) {
    replacements += 1;
    return `${prefix}${unit === 'rem' ? '0.75rem' : '12px'}`;
  }
  return match;
};

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  let next = source
    .replace(/(font-size\s*:\s*)(\d*\.?\d+)(rem|px)/gi, clamp)
    .replace(/(fontSize\s*:\s*['"])(\d*\.?\d+)(rem|px)/g, clamp)
    .replace(/(\bfont\s*:\s*[^;{}\n]*?)(\d*\.\d+)(rem)(?=[/\s])/gi, clamp);
  if (next !== source) {
    fs.writeFileSync(file, next);
    changed += 1;
  }
}

console.log(`Normalized ${replacements} text sizes in ${changed} files.`);
