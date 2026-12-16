export const columns = {
  Exercises: ['Exercise ID', 'Name', 'Category', 'Description', 'Targets', 'Equipment',
    'People needed', 'Space needed', 'Suitable gyms', 'Default repetitions',
    'Image Drive ID', 'Image URL', 'Video URL'],
  Practices: ['Practice ID', 'Name', 'Actual session', 'Training notes'],
  'Practice Exercises': ['Entry ID', 'Practice ID', 'Exercise ID', 'Position'],
}

export const categories = ['Volleyball', 'Workout', 'Warmup']

export const key = text => String(text).toLowerCase().replace(/[\s_-]/g, '')
const list = text => text.split(/[,;\n]/).map(s => s.trim()).filter(Boolean)

function rows(tabs, name, required) {
  const [header, ...data] = tabs[name] || []
  if (!header) return []
  const headers = header.map(key)
  for (const column of required) {
    if (!headers.includes(key(column))) throw new Error(`Add a “${column}” column to ${name} in row 1.`)
  }
  return data.map(row => Object.fromEntries(headers.map((h, i) => [h, String(row[i] ?? '').trim()])))
    .filter(row => Object.values(row).some(Boolean))
}

export function webLink(text) {
  try {
    const url = new URL(text)
    if (url.protocol === 'https:') return url.href
  } catch { /* A broken media link should not hide the exercise. */ }
  return ''
}

export function driveId(text) {
  if (!text) return ''
  if (/^[\w-]+$/.test(text)) return text
  const link = webLink(text)
  if (!link) return ''
  const url = new URL(link)
  if (url.hostname !== 'drive.google.com') return ''
  const id = url.pathname.match(/\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id')
  return id && /^[\w-]+$/.test(id) ? id : ''
}

// Sheets serial dates are wall-clock values, not UTC instants. Sort them on
// the same Prague calendar as ISO timestamps that include an explicit offset.
const prague = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague', dateStyle: 'short', timeStyle: 'medium',
})
export function sessionDate(value) {
  if (!value) return ''
  if (/^\d{1,6}(\.\d+)?$/.test(value)) {
    const date = new Date(Math.round((Number(value) - 25569) * 86400) * 1000)
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
  if (!/^\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(value)) return ''
  const zoned = /Z$|[+-]\d\d:\d\d$/.test(value)
  const date = new Date(zoned || value.length === 10 ? value : `${value.replace(' ', 'T')}Z`)
  if (isNaN(date)) return ''
  return zoned ? prague.format(date).slice(0, 16) : date.toISOString().slice(0, 16).replace('T', ' ')
}

export function parseWorkbook(tabs) {
  if (!Object.hasOwn(tabs, 'Exercises')) throw new Error('Choose a Google Sheet with an Exercises tab. The template shows the expected layout.')
  const exercises = rows(tabs, 'Exercises', ['Name', 'Category']).map(row => {
    const image = row.imagedriveid || row.imagefileid || row.imageurl || ''
    const imageId = driveId(image)
    return {
      id: row.exerciseid || row.id, name: row.name || 'Unnamed exercise',
      retired: row.retired?.toLowerCase() === 'true',
      category: categories.find(name => key(name) === key(row.category)) || 'Volleyball',
      description: row.description, targets: list(row.targets || ''), equipment: list(row.equipment || ''),
      people: row.peopleneeded, space: row.spaceneeded, gyms: list(row.suitablegyms || ''),
      reps: row.defaultrepetitions, imageId, imageUrl: imageId ? '' : webLink(image),
      video: webLink(row.videourl),
    }
  })
  const byId = new Map()
  for (const exercise of exercises) {
    if (!exercise.id) continue
    if (byId.has(exercise.id)) throw new Error(`Duplicate Exercise ID: ${exercise.id}. Use a unique ID for each exercise.`)
    byId.set(exercise.id, exercise)
  }
  const entries = rows(tabs, 'Practice Exercises', ['Practice ID', 'Exercise ID', 'Position'])
  const groups = new Map()
  for (const entry of entries) {
    const exercise = byId.get(entry.exerciseid)
    if (exercise) exercise.linked = true
    if (!entry.practiceid) continue
    if (!groups.has(entry.practiceid)) groups.set(entry.practiceid, [])
    groups.get(entry.practiceid).push(entry)
  }
  const practiceIds = new Set()
  const practices = rows(tabs, 'Practices', ['Practice ID', 'Name']).map(row => {
    if (!row.practiceid || practiceIds.has(row.practiceid)) throw new Error('Each practice needs a unique Practice ID.')
    practiceIds.add(row.practiceid)
    return {
      id: row.practiceid, name: row.name || 'Unnamed practice', notes: row.trainingnotes,
      date: sessionDate(row.actualsession || row.actualsessiontimestamp),
      items: (groups.get(row.practiceid) || [])
        .sort((a, b) => Number(a.position) - Number(b.position))
        .map(entry => byId.get(entry.exerciseid) || { missing: entry.exerciseid || 'No ID' }),
    }
  })
  const history = practices.filter(p => p.date).sort((a, b) => b.date.localeCompare(a.date))
  // Retired drills still resolve through byId for saved practices and history.
  return { exercises: exercises.filter(ex => !ex.retired), practices, history }
}
