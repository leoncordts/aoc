import fs from 'node:fs';
import path from 'node:path';

const failures = [];
const allFiles = [];
const walk = directory => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(target);
    else if (/\.(?:css|jsx|js)$/.test(entry.name)) allFiles.push(target);
  }
};
walk('src');

const read = file => fs.readFileSync(file, 'utf8');
const locate = (source, index) => source.slice(0, index).split('\n').length;
const failMatches = (file, pattern, message) => {
  const source = read(file);
  for (const match of source.matchAll(pattern)) failures.push(`${file}:${locate(source, match.index)} ${message}: ${match[0]}`);
};

for (const file of allFiles) {
  failMatches(file, /Rajdhani|Roboto Mono|Share Tech Mono|font-family\s*:\s*monospace|fontFamily\s*:\s*['"]monospace['"]/gi, 'nicht erlaubte Schrift');

  // The card artwork has its own fixed typography and remains unchanged.
  if (path.normalize(file) === path.normalize('src/components/CardOverhaul.css')) continue;

  const source = read(file);
  for (const match of source.matchAll(/font-size\s*:\s*([^;\n}]+)/gi)) {
    for (const size of match[1].matchAll(/(\d*\.?\d+)(rem|px)/gi)) {
      const value = Number(size[1]);
      if ((size[2].toLowerCase() === 'rem' && value < 0.75) || (size[2].toLowerCase() === 'px' && value < 12)) {
        failures.push(`${file}:${locate(source, match.index)} Text kleiner als 12px: ${match[0]}`);
      }
    }
  }
  for (const match of source.matchAll(/fontSize\s*:\s*[^,}\n]+/g)) {
    for (const size of match[0].matchAll(/['"](\d*\.?\d+)(rem|px)['"]/g)) {
      const value = Number(size[1]);
      if ((size[2] === 'rem' && value < 0.75) || (size[2] === 'px' && value < 12)) {
        failures.push(`${file}:${locate(source, match.index)} Text kleiner als 12px: ${match[0]}`);
      }
    }
  }
}

const referenceFiles = [
  'src/ui/index.jsx',
  'src/ui/CardView.jsx',
  'src/ui/RichGameText.jsx',
  'src/components/AuthScreen.jsx',
  'src/components/FirstRunPrologue.jsx',
  'src/components/GameShell.jsx',
  'src/components/NavigationHub.jsx',
  'src/components/RunSetupFlow.jsx',
];

for (const file of referenceFiles) {
  const source = read(file);
  for (const match of source.matchAll(/style=\{\{([^}]+)\}\}/g)) {
    if (!match[1].includes('--')) failures.push(`${file}:${locate(source, match.index)} statischer Inline-Style in Referenzkomponente`);
  }
}

for (const file of [
  'src/components/AuthScreen.jsx',
  'src/components/FirstRunPrologue.jsx',
  'src/components/AvatarLab.jsx',
  'src/components/RunSetupFlow.jsx',
]) failMatches(file, /<select\b/gi, 'native Auswahl in primärem Flow');

for (const file of ['src/ui/system.css', 'src/components/AuthScreen.css', 'src/components/FirstRunPrologue.css', 'src/components/AvatarLabEditorial.css']) {
  failMatches(file, /#[0-9a-f]{3,8}\b/gi, 'unkontrollierte Hexfarbe außerhalb der Tokens');
}

// Shared screen chrome must keep its colors and timing in the token file.
const tokens = read('src/ui/tokens.css');
const system = read('src/ui/system.css');
const requiredTokens = [
  '--ui-charcoal', '--ui-charcoal-hover', '--ui-charcoal-selected',
  '--ui-control-surface', '--ui-control-hover', '--ui-selection',
  '--ui-focus', '--ui-paper-bright', '--ui-text-secondary', '--ui-text-muted',
  '--ui-content-max', '--ui-reading-max', '--ui-dialog-max',
  '--type-action', '--motion-fast', '--motion-base', '--ease-ui-standard',
];
for (const token of requiredTokens) {
  if (!tokens.includes(`${token}:`)) failures.push(`src/ui/tokens.css: Token fehlt: ${token}`);
}

for (const [selector, declaration] of [
  ['.ui-button--primary', 'var(--ui-paper)'],
  ['.ui-choice[aria-pressed=', 'var(--ui-selection)'],
  ['.ui-segmented button[aria-pressed=', 'var(--ui-accent)'],
  ['.ui-dialog {', 'var(--ui-charcoal)'],
  [':focus-visible', 'var(--ui-focus)'],
  ['.nav-hub-aside {', 'var(--ui-charcoal)'],
]) {
  const index = system.indexOf(selector);
  const block = index < 0 ? '' : system.slice(index, system.indexOf('}', index) + 1);
  // Focus and choice selectors can be part of a selector list.
  const scope = selector === ':focus-visible' ? system.slice(system.lastIndexOf('/* Keyboard focus')) : block;
  if (!scope.includes(declaration)) failures.push(`src/ui/system.css: Zustand fehlt: ${selector} / ${declaration}`);
}

if (!system.includes('prefers-reduced-motion: reduce')) {
  failures.push('src/ui/system.css: Reduzierte Bewegung fehlt.');
}

if (failures.length) {
  console.error(`UI-Validierung fehlgeschlagen (${failures.length}):\n${failures.join('\n')}`);
  process.exit(1);
}

console.log('UI-Validierung erfolgreich: Tokens, Zustände, Typografie und Referenzkomponenten sind konform.');
