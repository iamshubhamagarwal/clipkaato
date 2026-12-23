import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fadeFilters, fileLabel, safeName, uniqueNames } from './output.js'

test('safeName', () => {
  assert.equal(safeName('a/b:c?  "d"'), 'a b c d')
  assert.equal(safeName('भजन क्लिप'), 'भजन क्लिप')
  assert.equal(safeName('...'), '')
})
test('fileLabel', () => {
  assert.equal(fileLabel({ start: 2073, end: 2203.5, name: '' }), '34m33s-36m43.5s')
  assert.equal(fileLabel({ start: 3661, end: 3700, name: '' }), '1h01m01s-1h01m40s')
  assert.equal(fileLabel({ start: 0, end: 1, name: 'Intro/1' }), 'Intro 1')
})
test('uniqueNames', () => assert.deepEqual(uniqueNames(['a', 'A', 'a']), ['a', 'A (2)', 'a (3)']))
test('fadeFilters never overlap on short clips', () => {
  assert.equal(fadeFilters(10, 0.5).video, 'fade=t=in:st=0:d=0.5,fade=t=out:st=9.5:d=0.5')
  assert.match(fadeFilters(0.6, 0.5).audio, /d=0\.3,afade=t=out:st=0\.3:d=0\.3/)
})
