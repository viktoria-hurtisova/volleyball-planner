import { categories, columns, driveId, key, parseWorkbook, webLink } from './workbook.js'

export function newDraft(kind, category = 'Volleyball') {
  return {
    id: crypto.randomUUID(), kind, name: '', category, description: '', targets: [], equipment: [],
    gyms: [], min: '', max: '', space: '', reps: '', image: '', video: '', file: null,
    notes: '', entries: [],
  }
}

function createRows(draft, exercises, uploadedId) {
  const name = draft.name.trim()
  if (!name) throw new Error('Enter a name.')
  if (draft.kind === 'practice') {
    if (!draft.entries.length) throw new Error('Add at least one exercise to the practice.')
    const ids = new Set(exercises.map(ex => ex.id))
    const entries = draft.entries.map(({ id, exerciseId }, index) => {
      if (!exerciseId || !ids.has(exerciseId)) {
        throw new Error(`Exercise ${index + 1} is no longer in the sheet. Remove it before saving.`)
      }
      return { 'Entry ID': id, 'Practice ID': draft.id, 'Exercise ID': exerciseId, Position: index + 1 }
    })
    return {
      Practices: [{ 'Practice ID': draft.id, Name: name, 'Training notes': draft.notes.trim() }],
      'Practice Exercises': entries,
    }
  }

  const { category, min, max } = draft
  if (!categories.includes(category)) throw new Error('Choose an exercise category.')
  const court = category !== 'Workout'
  const invalidCount = [min, max].some(count => count && !/^[1-9]\d*$/.test(count))
  if (court && (invalidCount || (max && (!min || +max < +min)))) {
    throw new Error('Enter a positive player count, with a maximum at least as large as the minimum.')
  }
  const image = draft.image.trim()
  const imageId = uploadedId || driveId(image)
  const video = draft.video.trim()
  if (image && !imageId && !webLink(image)) throw new Error('Use an HTTPS image link or a Drive file ID.')
  if (video && !webLink(video)) throw new Error('Use an HTTPS video link.')
  return { Exercises: [{
    'Exercise ID': draft.id, Name: name, Category: category, Description: draft.description.trim(),
    Targets: draft.targets.join(', '), Equipment: category === 'Volleyball' ? '' : draft.equipment.join(', '),
    'People needed': court ? (max && max !== min ? `${min}–${max}` : min) : '',
    'Space needed': court ? draft.space : '', 'Suitable gyms': court ? draft.gyms.join(', ') : '',
    'Default repetitions': court ? draft.reps.trim() : '',
    'Image Drive ID': imageId, 'Image URL': imageId ? '' : image, 'Video URL': video,
  }] }
}

function columnKey(name, title) {
  const label = key(title)
  if (name === 'Exercises' && label === 'id') return 'exerciseid'
  if (label === 'imagefileid') return 'imagedriveid'
  return label
}

// Never assume column positions or silently drop a populated field.
function arrange(name, keys, records) {
  return records.map(record => {
    const row = Array(keys.length).fill('')
    for (const [title, value] of Object.entries(record)) {
      if (value === '') continue
      const index = keys.indexOf(key(title))
      if (index < 0 || index !== keys.lastIndexOf(key(title))) {
        throw new Error(`The ${name} tab needs one “${title}” header in row 1. Check the sheet and retry.`)
      }
      row[index] = value
    }
    return row
  })
}

function rowData(values) {
  return { values: values.map(value => value === '' ? {} : ({
    userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: value },
  })) }
}

// Prepare a single Sheets transaction, including the ordered links of a practice.
// The demo uses the same projected rows without sending the requests anywhere.
export function planCreate({ tabs, sheetIds }, draft, uploadedId) {
  const current = parseWorkbook(tabs)
  const records = createRows(draft, current.exercises, uploadedId)
  const next = { ...tabs }
  const requests = []
  const used = new Set(Object.values(sheetIds))
  let nextId = 1
  const existing = (draft.kind === 'practice' ? current.practices : current.exercises)
    .find(item => item.id === draft.id)
  for (const [name, additions] of Object.entries(records)) {
    const rows = tabs[name] || []
    const header = rows[0] || columns[name]
    const keys = header.map(title => columnKey(name, title))
    const values = arrange(name, keys, additions)
    // A lost response can mean Google already accepted a previous attempt.
    if (existing) {
      const idIndex = keys.indexOf(key(columns[name][0]))
      const byId = new Map(rows.slice(1).map(row => [row[idIndex], row]))
      if (!values.every(row => {
        const saved = byId.get(row[idIndex])
        return saved && row.every((value, i) => String(saved[i] ?? '') === String(value))
      })) throw new Error('A different version of this draft was already saved. Close the form and refresh to review it.')
      continue
    }
    let sheetId = sheetIds[name]
    if (sheetId === undefined) {
      while (used.has(nextId)) nextId++
      sheetId = nextId++
      requests.push({ addSheet: { properties: { sheetId, title: name } } })
    }
    if (!rows.length) values.unshift(header)
    next[name] = [...rows, ...values]
    requests.push({ appendCells: { sheetId, rows: values.map(rowData), fields: 'userEnteredValue' } })
  }
  return { requests, tabs: next, data: existing ? current : parseWorkbook(next) }
}
