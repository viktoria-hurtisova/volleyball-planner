import { key, parseWorkbook } from './workbook.js'

const links = 'Practice Exercises'

function column(header, ...names) {
  const indexes = header.flatMap((title, i) => names.includes(key(title)) ? [i] : [])
  if (indexes.length !== 1) throw new Error('Missing or duplicate column. Check the sheet headers and refresh.')
  return indexes[0]
}

function matchingRows(rows, id, ...names) {
  if (!rows?.length) return []
  const index = column(rows[0], ...names)
  return rows.flatMap((row, i) => i > 0 && String(row[index] ?? '').trim() === id ? [i] : [])
}

function recordIndex(rows, id, ...names) {
  const matches = matchingRows(rows, id, ...names)
  if (matches.length !== 1) throw new Error('Could not identify a unique record. Refresh the sheet and try again.')
  return matches[0]
}

// Re-resolve IDs on the latest sheet, not by their positions in a filtered list.
export function planRemoval({ tabs, sheetIds, exerciseWidth }, section, item) {
  if (!['exercises', 'practices', 'history'].includes(section) || !item?.id) {
    throw new Error('This record needs a unique ID before it can be removed.')
  }
  const current = parseWorkbook(tabs)[section].find(record => record.id === item.id)
  if (!current || JSON.stringify(current) !== JSON.stringify(item)) {
    throw new Error('This record or its links changed. Close this dialog, refresh and review it before removing it.')
  }
  const next = { ...tabs }
  const requests = []

  function removeRows(name, indexes) {
    if (!indexes.length) return
    // Deleting from the bottom keeps earlier row indexes valid within the batch.
    for (const i of [...indexes].reverse()) {
      requests.push({ deleteDimension: { range: {
        sheetId: sheetIds[name], dimension: 'ROWS', startIndex: i, endIndex: i + 1,
      } } })
    }
    const removed = new Set(indexes)
    next[name] = tabs[name].filter((_, i) => !removed.has(i))
  }

  function setCell(name, rowIndex, columnIndex, value) {
    const cell = value === '' ? {} : { userEnteredValue: value === true ? { boolValue: true } : { stringValue: value } }
    requests.push({ updateCells: {
      start: { sheetId: sheetIds[name], rowIndex, columnIndex },
      rows: [{ values: [cell] }], fields: 'userEnteredValue',
    } })
    if (next[name] === tabs[name]) next[name] = [...tabs[name]]
    next[name][rowIndex] = [...next[name][rowIndex]]
    while (next[name][rowIndex].length < columnIndex) next[name][rowIndex].push('')
    next[name][rowIndex][columnIndex] = value
  }

  if (section === 'exercises') {
    const rows = tabs.Exercises
    const index = recordIndex(rows, item.id, 'exerciseid', 'id')
    if (!current.linked) {
      removeRows('Exercises', [index])
    } else {
      // Retain the original exercise and ID for every prior appearance.
      let retired
      if (rows[0].some(title => key(title) === 'retired')) {
        retired = column(rows[0], 'retired')
      } else {
        retired = rows.reduce((width, row) => Math.max(width, row.length), 0)
        if (retired >= exerciseWidth) {
          requests.push({ appendDimension: { sheetId: sheetIds.Exercises, dimension: 'COLUMNS', length: 1 } })
        }
        setCell('Exercises', 0, retired, 'Retired')
      }
      setCell('Exercises', index, retired, true)
    }
  } else {
    const index = recordIndex(tabs.Practices, item.id, 'practiceid')
    if (section === 'history') {
      const date = column(tabs.Practices[0], 'actualsession', 'actualsessiontimestamp')
      setCell('Practices', index, date, '')
    } else {
      removeRows(links, matchingRows(tabs[links], item.id, 'practiceid'))
      removeRows('Practices', [index])
    }
  }
  return { requests, tabs: next, data: parseWorkbook(next) }
}
