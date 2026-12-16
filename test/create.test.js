import test from 'node:test'
import assert from 'node:assert/strict'
import { newDraft, planCreate } from '../src/create.js'
import { AccessError, saveToSheet } from '../src/google.js'
import { sample } from '../src/sample.js'
import { columns } from '../src/workbook.js'

const sheetIds = { Exercises: 0, Practices: 73, 'Practice Exercises': 24 }
const base = 'https://sheets.googleapis.com/v4/spreadsheets/selected'

function mockGoogle(t, tabs = sample) {
  const state = { tabs, batches: [], uploads: [], status: 200 }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-only')
    if (url === `${base}:batchUpdate`) {
      assert.equal(options.method, 'POST')
      state.batches.push(JSON.parse(options.body).requests)
      if (state.offline) throw new TypeError('Connection lost')
      return Response.json({}, { status: state.status })
    }
    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files?')) {
      state.uploads.push(options)
      return Response.json({ id: 'private-diagram' })
    }
    assert.equal(options.method, 'GET')
    if (url.startsWith(`${base}?fields=`)) {
      return Response.json({ sheets: Object.keys(state.tabs).map(title => ({
        properties: { sheetId: sheetIds[title], title },
      })) })
    }
    assert.ok(url.startsWith(`${base}/values:batchGet?`))
    const ranges = new URL(url).searchParams.getAll('ranges')
    return Response.json({ valueRanges: ranges.map(range => ({ values: state.tabs[range.slice(1, -1)] })) })
  })
  return state
}

function practice() {
  return {
    ...newDraft('practice'), name: 'Mixed session', notes: '=Focus on control\nRotate after every round',
    entries: ['E5', 'E1', 'E5'].map(exerciseId => ({ id: crypto.randomUUID(), exerciseId })),
  }
}

test('append targets the selected spreadsheet, including sheet ID zero and reordered columns', async t => {
  const state = mockGoogle(t, { Exercises: [['Name', 'Category', 'Other', 'Exercise ID', 'Description']] })
  const draft = { ...newDraft('exercise'), name: '=1+1', description: 'First line\nSecond line' }
  const data = await saveToSheet('selected', 'test-only', draft)
  assert.equal(data.exercises[0].name, '=1+1')
  assert.deepEqual(state.batches, [[{ appendCells: {
    sheetId: 0, fields: 'userEnteredValue', rows: [{ values: [
      { userEnteredValue: { stringValue: '=1+1' } },
      { userEnteredValue: { stringValue: 'Volleyball' } },
      {},
      { userEnteredValue: { stringValue: draft.id } },
      { userEnteredValue: { stringValue: draft.description } },
    ] }],
  } }]])
})

test('practice, literal notes and repeated exercises with numeric order use one atomic batch', async t => {
  const state = mockGoogle(t)
  const draft = practice()
  const book = await saveToSheet('selected', 'test-only', draft)
  assert.equal(state.batches.length, 1)
  assert.equal(state.batches[0].length, 2)
  const [session, links] = state.batches[0].map(req => req.appendCells)
  assert.equal(session.sheetId, 73)
  assert.equal(links.sheetId, 24)
  assert.deepEqual(session.rows[0].values[3].userEnteredValue, { stringValue: draft.notes })
  assert.deepEqual(links.rows.map(row => row.values.map(cell => cell.userEnteredValue)),
    draft.entries.map(({ id, exerciseId }, i) => [
      { stringValue: id }, { stringValue: draft.id }, { stringValue: exerciseId }, { numberValue: i + 1 },
    ]))
  assert.deepEqual(book.practices.at(-1).items.map(item => item.id), ['E5', 'E1', 'E5'])
  assert.equal(book.history.length, 2)
})

test('the planner can start with a blank Exercises tab and add missing practice tabs in place', () => {
  const draft = { ...newDraft('exercise', 'Warmup'), name: 'High knees', reps: '30 seconds' }
  const first = planCreate({ tabs: { Exercises: [] }, sheetIds: { Exercises: 0 } }, draft)
  assert.deepEqual(first.tabs.Exercises[0], columns.Exercises)
  assert.equal(first.data.exercises[0].reps, '30 seconds')
  const item = { ...practice(), entries: [{ id: 'entry', exerciseId: draft.id }] }
  const { requests, data } = planCreate({ tabs: first.tabs, sheetIds: { Exercises: 0, Other: 1 } }, item)
  assert.deepEqual(requests.filter(r => r.addSheet).map(r => r.addSheet.properties),
    [{ sheetId: 2, title: 'Practices' }, { sheetId: 3, title: 'Practice Exercises' }])
  assert.equal(requests[1].appendCells.rows.length, 2)
  assert.equal(requests[3].appendCells.rows.length, 2)
  assert.equal(data.practices[0].items[0].name, 'High knees')
})

test('exercise fields round-trip by category without carrying over hidden controls', () => {
  const draft = {
    ...newDraft('exercise'), name: 'Receive', targets: ['Passing', 'Digging'], equipment: ['Ball'],
    gyms: ['Karlin', 'Hostivar'], space: 'Whole court', min: '4', max: '8', reps: '10 per player',
    image: 'https://drive.google.com/file/d/diagram1/view', video: 'https://example.org/video',
  }
  const create = patch => planCreate({ tabs: sample, sheetIds }, { ...draft, ...patch }).data.exercises.at(-1)
  const volley = create({})
  assert.equal(volley.people, '4–8')
  assert.equal(create({ max: '' }).people, '4')
  assert.equal(volley.imageId, 'diagram1')
  assert.equal(volley.video, draft.video)
  assert.deepEqual(volley.gyms, draft.gyms)
  assert.deepEqual(volley.equipment, [])
  const workout = create({ category: 'Workout', targets: ['Core'] })
  assert.deepEqual(workout.equipment, ['Ball'])
  assert.equal(workout.people, '')
  assert.deepEqual(workout.gyms, [])
  assert.equal(workout.reps, '')
})

test('invalid drafts, missing IDs, stale exercise links and incompatible headers never write', async t => {
  const state = mockGoogle(t)
  const save = draft => saveToSheet('selected', 'test-only', draft)
  const drill = { ...newDraft('exercise'), name: 'Pass' }
  await assert.rejects(save({ ...drill, name: '   ' }), /name/)
  await assert.rejects(save({ ...drill, min: '5', max: '3' }), /player/)
  await assert.rejects(save({ ...drill, video: 'not a link' }), /HTTPS/)
  await assert.rejects(save({ ...practice(), entries: [] }), /at least one/)
  state.tabs = { Exercises: [['Name', 'Category']] }
  await assert.rejects(save(practice()), /no longer/)
  await assert.rejects(save(drill), /Exercise ID/)
  state.tabs = { Exercises: [['Exercise ID', 'Name', 'Category', 'Name']] }
  await assert.rejects(save(drill), /one “Name”/)
  assert.equal(state.batches.length, 0)
})

test('a retry after a lost response recognizes the already-saved IDs instead of duplicating a practice', async t => {
  const state = mockGoogle(t)
  const draft = practice()
  state.offline = true
  await assert.rejects(saveToSheet('selected', 'test-only', draft), /did not confirm/)
  state.tabs = planCreate({ tabs: sample, sheetIds }, draft).tabs
  state.offline = false
  const data = await saveToSheet('selected', 'test-only', draft)
  assert.equal(data.practices.filter(p => p.id === draft.id).length, 1)
  await assert.rejects(saveToSheet('selected', 'test-only', { ...draft, name: 'Changed' }), /already saved/)
  assert.equal(state.batches.length, 1)
})

test('a private image is uploaded once, even when the sheet write requires reconnecting', async t => {
  const state = mockGoogle(t)
  const file = new File(['test image bytes'], 'drill.png', { type: 'image/png' })
  const draft = { ...newDraft('exercise'), name: 'Serve', file }
  state.status = 401
  await assert.rejects(saveToSheet('selected', 'test-only', draft), AccessError)
  state.status = 200
  const data = await saveToSheet('selected', 'test-only', draft)
  assert.equal(data.exercises.at(-1).imageId, 'private-diagram')
  assert.equal(state.uploads.length, 1)
  assert.match(state.uploads[0].headers['Content-Type'], /multipart\/related/)
  assert.match(await state.uploads[0].body.text(), /test image bytes/)
  assert.equal(state.batches[0][0].appendCells.rows[0].values[10].userEnteredValue.stringValue, 'private-diagram')
})
