import assert from 'node:assert/strict';
import test from 'node:test';
import { getRichTextTone, tokenizeGameText } from '../src/logic/richText.js';

test('semantic game text highlights factions and mechanical values without colouring prose', () => {
  const segments = tokenizeGameText('Shadow Power stärkt +8 Intrige und +4 Gewalt, sobald drei Karten im Squad sind.');
  const marked = segments.filter(segment => segment.tone).map(segment => [segment.text, segment.tone]);

  assert.deepEqual(marked, [
    ['Shadow Power', 'faction'],
    ['+8', 'positive'],
    ['Intrige', 'intrigue'],
    ['+4', 'positive'],
    ['Gewalt', 'force'],
  ]);
});

test('resource values inherit their semantic tone', () => {
  assert.equal(getRichTextTone('3 EP'), 'energy');
  assert.equal(getRichTextTone('120 HP'), 'integrity');
  assert.equal(getRichTextTone('450 GTI'), 'gti');
  assert.equal(getRichTextTone('500 Credits'), 'currency');
  assert.equal(getRichTextTone('-12'), 'danger');
});
