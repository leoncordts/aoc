import test from 'node:test';
import assert from 'node:assert/strict';
import { formatApexYears } from '../src/logic/apexDisplay.js';

test('Apex names and moments display full years', () => {
  assert.equal(formatApexYears('Satoshi Nakamoto ’09'), 'Satoshi Nakamoto 2009');
  assert.equal(formatApexYears('Genesis-Block ’09'), 'Genesis-Block 2009');
  assert.equal(formatApexYears('Trinity-Test ’45'), 'Trinity-Test 1945');
  assert.equal(formatApexYears('I Have a Dream ’63'), 'I Have a Dream 1963');
  assert.equal(formatApexYears('ChatGPT-Launch 2022'), 'ChatGPT-Launch 2022');
});
