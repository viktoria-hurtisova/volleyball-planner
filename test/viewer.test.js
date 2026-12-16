import test from 'node:test'
import assert from 'node:assert/strict'
import { columns, parseWorkbook, sessionDate } from '../src/workbook.js'
import { AccessError, readImage, readSheet } from '../src/google.js'
import { sample } from '../src/sample.js'

test('template rows link by ID, not row order, and preserve repeated exercises', () => {
  const [header, ...entries] = sample['Practice Exercises']
  const book = parseWorkbook({ ...sample, 'Practice Exercises': [header, ...entries.reverse()] })
  assert.deepEqual(book.history.map(p => p.id), ['P2', 'P3'])
  assert.deepEqual(book.history[0].items.map(item => item.id), ['E1', 'E2', 'E1'])
  assert.equal(book.history[0].notes, sample.Practices[2][3])
  assert.deepEqual(book.exercises[3].gyms, ['Karlin', 'Hostivar'])
  assert.equal(book.exercises[3].space, 'Whole court')
})

test('Warmup is recognized in existing sheets and linked practices and history', () => {
  const { exercises } = parseWorkbook({ Exercises: [
    ['Name', 'Category'], ['Run', 'warm-up'], ['Skip', 'Warm Up'], ['Pass', 'Volleyball'], ['Press', 'Workout'],
  ] })
  assert.deepEqual(exercises.map(ex => ex.category), ['Warmup', 'Warmup', 'Volleyball', 'Workout'])
  const book = parseWorkbook(sample)
  const warmup = book.exercises.find(ex => ex.category === 'Warmup')
  assert.equal(warmup.reps, '2 × 20 seconds')
  assert.equal(book.practices[0].items[0], warmup)
  assert.equal(book.history[1].items[0], warmup)
})

test('a single Exercises tab works with empty, reordered or short rows', () => {
  assert.deepEqual(parseWorkbook({ Exercises: [] }), { exercises: [], practices: [], history: [] })
  const result = parseWorkbook({ Exercises: [['category', 'name', 'Equipment'], [], ['Workout', 'Shuffle']] })
  assert.equal(result.exercises.length, 1)
  assert.equal(result.exercises[0].name, 'Shuffle')
  assert.deepEqual(result.exercises[0].equipment, [])
  assert.throws(() => parseWorkbook({ Exercises: [['Name']] }), /Category/)
  assert.throws(() => parseWorkbook({}), /Exercises tab/)
})

test('missing references remain visible, and duplicate IDs do not link to the wrong row', () => {
  const partial = { ...sample, Exercises: [columns.Exercises] }
  assert.equal(parseWorkbook(partial).practices[0].items[0].missing, 'E5')
  assert.throws(() => parseWorkbook({ Exercises: [...sample.Exercises, sample.Exercises[1]] }), /Duplicate/)
})

test('Sheets date serials use local wall time; ISO instants use Prague daylight saving time', () => {
  assert.equal(sessionDate('25569.75'), '1970-01-01 18:00')
  assert.equal(sessionDate('2026-01-01T18:00:00Z'), '2026-01-01 19:00')
  assert.equal(sessionDate('2026-06-01T18:00:00Z'), '2026-06-01 20:00')
  assert.equal(sessionDate('2026-06-01 18:00'), '2026-06-01 18:00')
  assert.equal(sessionDate('next week'), '')
})

test('a diagram and video can coexist; broken media leaves text intact', () => {
  const { exercises } = parseWorkbook({ Exercises: [
    ['Name', 'Category', 'Image URL', 'Video URL'],
    ['One', 'Volleyball', 'https://drive.google.com/file/d/drawing_01/view?usp=sharing', 'https://example.org/clip'],
    ['Two', 'Workout', 'https://example.org/diagram.png'],
    ['Three', 'Volleyball', 'not an image link', 'not a video link'],
  ] })
  assert.equal(exercises[0].imageId, 'drawing_01')
  assert.equal(exercises[0].video, 'https://example.org/clip')
  assert.equal(exercises[1].imageUrl, 'https://example.org/diagram.png')
  assert.equal(exercises[2].name, 'Three')
  assert.equal(exercises[2].imageUrl, '')
  assert.equal(exercises[2].video, '')
})

test('readSheet fetches just the relevant tabs and readImage requests private bytes, using GET only', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const request = new Request(url, options)
    calls.push(request)
    assert.equal(request.method, 'GET')
    assert.equal(request.headers.get('Authorization'), 'Bearer test-only')
    assert.equal(request.cache, 'no-store')
    if (calls.length === 1) return Response.json({
      sheets: ['Personal', 'Exercises'].map(title => ({ properties: { title } })),
    })
    if (calls.length === 2) return Response.json({ valueRanges: [{ values: sample.Exercises }] })
    return new Response(new Uint8Array([1, 2]), { headers: { 'Content-Type': 'image/png' } })
  })
  const result = await readSheet('test-book', 'test-only')
  assert.equal(result.exercises.length, 6)
  assert.deepEqual(new URL(calls[1].url).searchParams.getAll('ranges'), ["'Exercises'"])
  assert.match(calls[1].url, /spreadsheets\/test-book\/values:batchGet/)
  const image = await readImage('test-image', 'test-only')
  assert.equal(calls[2].url, 'https://www.googleapis.com/drive/v3/files/test-image?alt=media')
  assert.equal(image.type, 'image/png')
  assert.equal(image.size, 2)
})

test('expired authorization, inaccessible files and network loss give actionable errors', async t => {
  let status = 401
  t.mock.method(globalThis, 'fetch', async () => {
    if (!status) throw new TypeError('offline')
    return new Response('', { status })
  })
  await assert.rejects(readSheet('test', 'test-only'), /expired/)
  status = 403
  await assert.rejects(readSheet('test', 'test-only'), AccessError)
  status = 404
  await assert.rejects(readImage('test', 'test-only'), AccessError)
  status = null
  await assert.rejects(readSheet('test', 'test-only'), /internet connection/)
})
