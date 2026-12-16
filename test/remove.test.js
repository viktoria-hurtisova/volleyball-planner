import test from 'node:test'
import assert from 'node:assert/strict'
import { planRemoval } from '../src/remove.js'
import { newDraft, planCreate } from '../src/create.js'
import { removeFromSheet } from '../src/google.js'
import { sample } from '../src/sample.js'
import { parseWorkbook } from '../src/workbook.js'

const sheetIds = { Exercises: 0, Practices: 73, 'Practice Exercises': 24 }
const source = { tabs: sample, sheetIds }
const book = parseWorkbook(sample)

test('an unused exercise is deleted by ID after sorting, even with blank rows and identical names', () => {
  const tabs = { Exercises: [['Name', 'ID', 'Category'], ['Pass', 'a', 'Volleyball'], ['Pass', 'b', 'Volleyball']] }
  const item = parseWorkbook(tabs).exercises[0]
  const [header, first, second] = tabs.Exercises
  const sorted = { Exercises: [header, second, [], first] }
  const { data, requests } = planRemoval({ tabs: sorted, sheetIds }, 'exercises', item)
  assert.deepEqual(data.exercises.map(ex => ex.id), ['b'])
  assert.deepEqual(requests, [{ deleteDimension: { range: {
    sheetId: 0, dimension: 'ROWS', startIndex: 3, endIndex: 4,
  } } }])
  assert.equal(sorted.Exercises.length, 4)
})

test('retired exercises disappear from the library but still resolve in every saved session', () => {
  const { tabs, requests, data } = planRemoval({ ...source, exerciseWidth: sample.Exercises[0].length },
    'exercises', book.exercises[0])
  assert.equal(requests[0].appendDimension.dimension, 'COLUMNS')
  assert.equal(requests[1].updateCells.rows[0].values[0].userEnteredValue.stringValue, 'Retired')
  assert.equal(requests[2].updateCells.rows[0].values[0].userEnteredValue.boolValue, true)
  assert.equal(data.exercises.some(ex => ex.id === 'E1'), false)
  assert.deepEqual(data.history[0].items.map(ex => ex.id), ['E1', 'E2', 'E1'])
  assert.equal(data.history[0].items[0].name, 'Triangle passing')
  assert.equal(tabs['Practice Exercises'], sample['Practice Exercises'])
  const second = planRemoval({ tabs, sheetIds }, 'exercises', data.exercises[0])
  assert.equal(second.requests.length, 1)
  assert.equal(second.tabs.Exercises[0].filter(cell => cell === 'Retired').length, 1)
  const draft = { ...newDraft('practice'), name: 'Stale draft', entries: [{ id: 'item', exerciseId: 'E1' }] }
  assert.throws(() => planCreate({ tabs, sheetIds }, draft), /no longer/)
})

test('removing history clears only the selected timestamp, respecting reordered and alternate headers', () => {
  const tabs = { ...sample, Practices: [
    ['Training notes', 'Actual session timestamp', 'Name', 'Practice ID'],
    ['Keep', '2026-03-03 18:00', 'Same name', 'P1'],
    ['Keep too', '2026-03-04 18:00', 'Same name', 'P2'],
  ] }
  const { data, requests, tabs: next } = planRemoval({ tabs, sheetIds }, 'history', parseWorkbook(tabs).history[0])
  assert.deepEqual(requests, [{ updateCells: { start: { sheetId: 73, rowIndex: 2, columnIndex: 1 },
    rows: [{ values: [{}] }], fields: 'userEnteredValue' } }])
  assert.deepEqual(next.Practices[2], ['Keep too', '', 'Same name', 'P2'])
  assert.deepEqual(data.history.map(p => p.id), ['P1'])
  assert.deepEqual(data.practices[1].items.map(ex => ex.id), ['E1', 'E2', 'E1'])
  assert.equal(tabs.Practices[2][1], '2026-03-04 18:00')
})

test('a practice and only its links are removed bottom-up in one batch in the selected sheet', async t => {
  const [header, a, b, c, d, e, f, g, h] = sample['Practice Exercises']
  const tabs = { ...sample, 'Practice Exercises': [header, d, a, b, [], e, c, g, f, h] }
  const posts = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'POST') {
      posts.push({ url, requests: JSON.parse(options.body).requests })
      return Response.json({})
    }
    if (url.includes('?fields=')) return Response.json({
      sheets: Object.entries(sheetIds).map(([title, sheetId]) => ({ properties: { title, sheetId } })),
    })
    return Response.json({ valueRanges: Object.values(tabs).map(values => ({ values })) })
  })
  const data = await removeFromSheet('selected', 'test-only', 'practices', book.practices[1])
  assert.equal(posts.length, 1)
  assert.equal(posts[0].url, 'https://sheets.googleapis.com/v4/spreadsheets/selected:batchUpdate')
  assert.deepEqual(posts[0].requests.map(request => request.deleteDimension.range),
    [[24, 8], [24, 5], [24, 1], [73, 2]].map(([sheetId, startIndex]) =>
      ({ sheetId, dimension: 'ROWS', startIndex, endIndex: startIndex + 1 })))
  assert.deepEqual(data.history.map(p => p.id), ['P3'])
  assert.deepEqual(data.practices.map(p => p.items.map(ex => ex.id)), [['E5', 'E6', 'E4'], ['E5', 'E3']])
  assert.equal(data.exercises.length, book.exercises.length)
})

test('missing IDs, ambiguous headers, changed records and changed links block destructive writes', () => {
  assert.throws(() => planRemoval(source, 'exercises', {}), /unique ID/)
  assert.throws(() => planRemoval(source, 'history', book.practices[0]), /changed/)
  assert.throws(() => planRemoval(source, 'practices', { ...book.practices[0], notes: 'Older notes' }), /changed/)
  assert.throws(() => planRemoval(source, 'exercises', { ...book.exercises[0], linked: false }), /changed/)
  const tabs = { ...sample, 'Practice Exercises': sample['Practice Exercises'].slice(0, -1) }
  assert.throws(() => planRemoval({ tabs, sheetIds }, 'practices', book.practices[2]), /changed/)
  const ambiguous = { ...sample, Exercises: [[...sample.Exercises[0], 'ID'], ...sample.Exercises.slice(1)] }
  assert.throws(() => planRemoval({ tabs: ambiguous, sheetIds }, 'exercises', book.exercises[0]), /duplicate column/)
})
