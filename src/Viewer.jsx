import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, ClipboardList, Dumbbell, FolderOpen, History,
  ImageIcon, LogOut, Maximize2, Plus, RefreshCw, Search, Volleyball, X } from 'lucide-react'
import { AccessError, pickFile, readImage } from './google.js'
import { categories } from './workbook.js'
import CreateForm from './CreateForm.jsx'

export const sections = [
  { key: 'exercises', title: 'Exercises', icon: Volleyball, description: 'Drills, workouts and warmups' },
  { key: 'practices', title: 'Practices', icon: ClipboardList, description: 'View practice plans and notes' },
  { key: 'history', title: 'History', icon: History, description: 'Revisit past training sessions' },
]

export function Modal({ title, children, close }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} onCancel={close} aria-label={title}
    onClick={e => { if (e.target === ref.current) close() }}>
    <div className="dialog-body">
      <div className="row between"><h2>{title}</h2>
        <button type="button" className="icon" aria-label="Close" onClick={close}><X /></button>
      </div>
      {children}
    </div>
  </dialog>
}

function Diagram({ exercise, connection }) {
  const [src, setSrc] = useState(exercise.imageUrl)
  const [error, setError] = useState('')
  const [large, setLarge] = useState(false)
  const [retry, setRetry] = useState(0)
  const { imageId, name } = exercise
  const token = connection?.token
  useEffect(() => {
    setError('')
    setSrc(exercise.imageUrl)
    if (!imageId || !token) return
    let active = true
    let url
    readImage(imageId, token).then(file => {
      if (active) {
        url = URL.createObjectURL(file)
        setSrc(url)
      }
    }).catch(err => {
      if (active) setError(err instanceof AccessError ? 'Select this private diagram in Drive to allow access.' : err.message)
    })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [token, exercise, imageId, retry])

  async function grant() {
    try {
      const file = await pickFile(connection.config, token, true)
      if (!file) return
      if (file.id !== imageId) {
        setError('This file does not match the diagram ID in the sheet.')
        return
      }
      setError('')
      setRetry(value => value + 1)
    } catch (err) { setError(err.message) }
  }

  if (error) return <div className="media-error">
    <span>{error}</span>
    {imageId && token && <button className="text-button" onClick={grant}><ImageIcon /> Select diagram</button>}
  </div>
  if (!src) return <p role="status">Loading diagram…</p>
  const image = <img src={src} loading="lazy" alt={`${name} diagram`} referrerPolicy="no-referrer"
    onError={() => setError('Diagram unavailable. Check the image link or file format.')} />
  return <>
    <button className="diagram" aria-label={`Enlarge ${name} diagram`} onClick={() => setLarge(true)}>
      {image}<Maximize2 />
    </button>
    {large && <Modal title={name} close={() => setLarge(false)}>{image}</Modal>}
  </>
}

function RunningShoe() {
  return <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 5h5M1 9h4M2 13h2" />
    <g transform="rotate(14 16 13)">
      <path d="M7 8q4 3 7-2l5 5q1 1 4 1a4 4 0 0 1 4 4q0 3-5 3H7q-2 0-2-2z" />
      <path d="M6 15q14 3 20 0M16 8l-2 2m5 1-2 2" />
    </g>
  </svg>
}

const categoryIcons = { Volleyball, Workout: Dumbbell, Warmup: RunningShoe }

function Exercise({ exercise: ex, connection }) {
  if (ex.missing) return <p>Exercise not found: {ex.missing}</p>
  const Icon = categoryIcons[ex.category]
  const equipment = ex.equipment.join(', ') || 'None'
  const facts = {
    Workout: { Equipment: equipment },
    Warmup: { Equipment: equipment, Players: ex.people, Space: ex.space, Gyms: ex.gyms.join(', '), Repetitions: ex.reps },
    Volleyball: { Players: ex.people || 'Not specified', Space: ex.space || 'Not defined',
      Gyms: ex.gyms.join(', ') || 'Not specified', Repetitions: ex.reps },
  }[ex.category]
  return <article className="exercise">
    <span className={`category ${ex.category.toLowerCase()}`}>
      <Icon />{ex.category}
    </span>
    <h3>{ex.name}</h3>
    {ex.targets.length > 0 && <div className="tags">{ex.targets.map((tag, i) => <span key={i}>{tag}</span>)}</div>}
    {ex.description && <p>{ex.description}</p>}
    <dl>{Object.entries(facts).filter(([, value]) => value).map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {(ex.imageId || ex.imageUrl) && <Diagram key={ex.imageId || ex.imageUrl} exercise={ex} connection={connection} />}
    {ex.video && <a className="text-button" href={ex.video} target="_blank" rel="noreferrer">Watch video <ArrowUpRight /></a>}
  </article>
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
})

function Practice({ practice, connection }) {
  const [open, setOpen] = useState(false)
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>
      <span><strong>{practice.name}</strong>
        <small>{practice.items.length} {practice.items.length === 1 ? 'exercise' : 'exercises'}
          {practice.date && ` · ${dateFormat.format(new Date(practice.date.replace(' ', 'T') + 'Z'))} Prague`}</small>
      </span>
      <ChevronDown />
    </summary>
    {open && <div className="plan">
      {practice.notes && <p className="notes"><strong>Training notes</strong>{practice.notes}</p>}
      {practice.items.length ? <ol>{practice.items.map((item, index) =>
        <li key={index}><Exercise exercise={item} connection={connection} /></li>)}</ol>
        : <p>No exercises linked to this practice.</p>}
    </div>}
  </details>
}

export default function Viewer({ book, initialTab, connection, refresh, switchFile, exit, busy,
  creating, setCreating, save, reconnect }) {
  const [tab, setTab] = useState(initialTab)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [recent, setRecent] = useState(null)
  const library = tab === 'exercises'
  const kind = library ? 'exercise' : 'practice'
  const items = book.data[tab]
  const visible = items.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())
    && (!library || category === 'All' || item.category === category))
  const justAdded = visible.findIndex(item => recent && item.id === recent.id)
  if (justAdded > 0) visible.unshift(...visible.splice(justAdded, 1))

  function saved(draft) {
    setRecent({ id: draft.id, name: draft.name.trim(), category: draft.category })
    setQuery('')
    setCategory('All')
    setCreating(false)
    window.scrollTo(0, 0)
  }

  return <main className="container reader">
    <div className="file-row">
      <strong>{book.name}</strong>
      <div className="row actions">
        {connection && <>
          <button disabled={busy} className="text-button" onClick={() => { setRecent(null); refresh() }}><RefreshCw /> Refresh</button>
          <button disabled={busy} className="text-button" onClick={switchFile}><FolderOpen /> Switch sheet</button>
        </>}
        <button disabled={busy} className="text-button" onClick={exit}><LogOut /> {connection ? 'Disconnect' : 'Exit demo'}</button>
      </div>
    </div>
    <nav aria-label="Playbook">
      {sections.map(({ key, icon: Icon, title }) => <button key={key}
        aria-current={tab === key ? 'page' : undefined}
        onClick={() => { setTab(key); setQuery(''); setRecent(null) }}><Icon />{title}</button>)}
    </nav>
    <div className="toolbar">
      <h1>{sections.find(s => s.key === tab).title} <small>{visible.length}</small></h1>
      {tab !== 'history' && <button type="button" className="button new-record" disabled={busy}
        onClick={() => setCreating(true)}><Plus />New {kind}</button>}
      <div className="filters">
        <label className="search"><Search /><input type="search" aria-label="Search by name" placeholder="Search by name"
          value={query} onChange={e => setQuery(e.target.value)} /></label>
        {library && <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="All">All categories</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </select>}
      </div>
    </div>
    {recent && <div className="saved" role="status">
      <Check /><span>{recent.name} {connection ? `saved to ${book.name}` : 'added to this demo only'}.</span>
      <button className="text-button" disabled={busy} onClick={() => setCreating(true)}>Add another</button>
      <button className="icon" aria-label="Dismiss confirmation" onClick={() => setRecent(null)}><X /></button>
    </div>}
    {creating && <CreateForm kind={kind} category={category === 'All' ? recent?.category : category}
      icons={categoryIcons} book={book} connection={connection} save={save} reconnect={reconnect}
      saved={saved} close={() => setCreating(false)} />}
    {visible.length === 0 ? <p className="empty">
      {items.length ? 'No matches. Try a different search or category.' :
        tab === 'history' ? 'No completed practices. Dated sessions appear here, newest first.' :
        `No ${tab} yet. Choose New ${kind} to get started.`}
    </p> : <div className={library ? 'library' : 'practice-list'}>
      {visible.map((item, index) => library
        ? <Exercise key={item.id || index} exercise={item} connection={connection} />
        : <Practice key={`${tab}-${item.id || index}`} practice={item} connection={connection} />)}
    </div>}
  </main>
}
