import React, { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, FileSpreadsheet, ImagePlus, LoaderCircle, Plus, Search, X } from 'lucide-react'
import { categories } from './workbook.js'
import { newDraft } from './create.js'
import { AccessError, imageTypes } from './google.js'
import './create.css'

const skills = ['Passing', 'Setting', 'Digging']
const fitnessTargets = ['Stamina', 'Arms', 'Back', 'Butt', 'Legs', 'Core']
const equipment = ['Dumbbells', 'Workout mat', 'Slamball/keg', 'Weights', 'Net', 'Skipping ropes', 'Bench', 'Ball', 'Ladders']

function Choices({ label, options, selected, change }) {
  return <fieldset className="choices">
    <legend>{label}</legend>
    <div>{options.map(option => {
      const active = selected.includes(option)
      return <button key={option} type="button" aria-pressed={active}
        onClick={() => change(active ? selected.filter(item => item !== option) : [...selected, option])}>
        {active && <Check />}{option}
      </button>
    })}</div>
  </fieldset>
}

function Upload({ draft, update }) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!draft.file) return
    const url = URL.createObjectURL(draft.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [draft.file])
  if (draft.file) return <div className="attachment">
    {preview && <img src={preview} alt="Diagram preview" />}
    <span>{draft.file.name}</span>
    <button type="button" className="icon" aria-label="Remove diagram" onClick={() => update({ file: null })}><X /></button>
  </div>
  return <label className="upload"><ImagePlus />Upload a private diagram
    <input type="file" accept={imageTypes.join(',')} onChange={e => {
      const file = e.target.files[0]
      if (file) update({ file, image: '' })
    }} />
  </label>
}

function ExerciseFields({ draft, update, icons, demo }) {
  const { category } = draft
  return <>
    <fieldset className="choices">
      <legend>Category</legend>
      <div className="category-options">{categories.map(name => {
        const Icon = icons[name]
        return <button type="button" key={name} aria-pressed={name === category}
          onClick={() => {
            if (category !== name) update({ category: name, targets: [] })
          }}><Icon />{name}</button>
      })}</div>
    </fieldset>
    <label>Description
      <textarea value={draft.description} rows={3} placeholder="Setup, instructions and coaching cues"
        onChange={e => update({ description: e.target.value })} />
    </label>
    <Choices label="Targets" options={category === 'Volleyball' ? skills : fitnessTargets}
      selected={draft.targets} change={targets => update({ targets })} />
    {category !== 'Volleyball' && <Choices label="Equipment" options={equipment}
      selected={draft.equipment} change={equipment => update({ equipment })} />}
    {category !== 'Workout' && <>
      <div className="form-pair">
        <label>Players
          <input type="number" min="1" inputMode="numeric" value={draft.min} placeholder="Exact or min."
            onChange={e => update({ min: e.target.value })} />
        </label>
        <label>Max. players
          <input type="number" min={draft.min || 1} inputMode="numeric" value={draft.max} placeholder="If a range"
            onChange={e => update({ max: e.target.value })} />
        </label>
      </div>
      <div className="form-pair">
        <label>Space needed
          <select value={draft.space} onChange={e => update({ space: e.target.value })}>
            <option value="">Not defined</option><option>Half a court</option><option>Whole court</option>
          </select>
        </label>
        <label>Repetitions
          <input value={draft.reps} placeholder={category === 'Warmup' ? '2 × 20 seconds' : '10 per player'}
            onChange={e => update({ reps: e.target.value })} />
        </label>
      </div>
      <Choices label="Suitable gyms" options={['Karlin', 'Hostivar']}
        selected={draft.gyms} change={gyms => update({ gyms })} />
    </>}
    <div className="media-fields">
      <label>Video link<input type="url" placeholder="https://…" value={draft.video}
        onChange={e => update({ video: e.target.value })} /></label>
      {!draft.file && <label>Diagram link or Drive ID<input placeholder="https://…" value={draft.image}
        onChange={e => update({ image: e.target.value })} /></label>}
      {!demo && !draft.image.trim() && <>
        <Upload draft={draft} update={update} />
        <small>Up to 5 MB. The image goes to your Google Drive when you save.</small>
      </>}
    </div>
  </>
}

function PracticeFields({ draft, exercises, update, icons, createExercise, confirmation }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const { entries } = draft
  const available = exercises.filter(ex => ex.id && (!filter || ex.category === filter)
    && ex.name.toLowerCase().includes(search.trim().toLowerCase()))
  const byId = new Map(exercises.map(ex => [ex.id, ex]))

  function move(index, offset) {
    const reordered = [...entries]
    const [entry] = reordered.splice(index, 1)
    reordered.splice(index + offset, 0, entry)
    update({ entries: reordered })
  }

  return <>
    <div className="picker-panel">
      <div className="row between">
        <h3>Add exercises</h3>
        <button type="button" className="text-button" onClick={() => createExercise({ name: search.trim(), category: filter || 'Volleyball' })}>
          <Plus />New exercise
        </button>
      </div>
      {confirmation && <p role="status">{confirmation}</p>}
      <div className="filters">
        <label className="search"><Search />
          <input type="search" aria-label="Find exercise" placeholder="Find an exercise" value={search}
            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
            onChange={e => setSearch(e.target.value)} />
        </label>
        <select aria-label="Filter exercises" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All categories</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="picker-results">
        {available.map(ex => {
          const Icon = icons[ex.category]
          const count = entries.filter(entry => entry.exerciseId === ex.id).length
          return <button type="button" key={ex.id} aria-label={`Add ${ex.name}`} onClick={() =>
            update({ entries: [...entries, { id: crypto.randomUUID(), exerciseId: ex.id }] })}>
            <span className={`category ${ex.category.toLowerCase()}`}><Icon /></span>
            <span>{ex.name}<small>{ex.category}{ex.reps && ` · ${ex.reps}`}</small></span>
            {count > 0 && <small>×{count}</small>}<Plus />
          </button>
        })}
        {!available.length && <p>{exercises.length ? 'No matching exercises.' : 'Choose New exercise to start your library.'}</p>}
      </div>
      {exercises.some(ex => !ex.id) && <small>Exercises without an Exercise ID can’t be linked.</small>}
    </div>
    <div>
      <h3 aria-live="polite">Practice order ({entries.length})</h3>
      {!entries.length && <p className="order-hint">Tap + to add an exercise. Tap it again to repeat it.</p>}
      <ol className="order-list">
        {entries.map(({ id, exerciseId }, index) => {
          const ex = byId.get(exerciseId)
          const name = ex?.name || 'Exercise no longer available'
          return <li key={id}>
            <span className="step-number">{index + 1}</span>
            <span>{name}{ex?.reps && <small>{ex.reps}</small>}</span>
            <button className="icon" type="button" disabled={!index} aria-label={`Move ${name} up`} onClick={() => move(index, -1)}><ArrowUp /></button>
            <button className="icon" type="button" disabled={index === entries.length - 1} aria-label={`Move ${name} down`} onClick={() => move(index, 1)}><ArrowDown /></button>
            <button className="icon" type="button" aria-label={`Remove ${name}`} onClick={() =>
              update({ entries: entries.filter(entry => entry.id !== id) })}><X /></button>
          </li>
        })}
      </ol>
    </div>
    <label>Training notes<textarea rows={3} value={draft.notes} placeholder="Reminders, timing or focus for the session"
      onChange={e => update({ notes: e.target.value })} /></label>
  </>
}

export default function CreateForm({ kind, category, icons, book, connection, save, reconnect, close, saved, initialName = '' }) {
  const dialog = useRef(null)
  const [draft, setDraft] = useState(() => ({ ...newDraft(kind, category), name: initialName }))
  const [inlineExercise, setInlineExercise] = useState(null)
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [denied, setDenied] = useState(false)
  const demo = !book.file
  const expired = !demo && !connection?.token
  const exercise = kind === 'exercise'
  const update = patch => setDraft(current => ({ ...current, ...patch }))

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    node.querySelector('input').focus()
    return () => node.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (pending || expired) return
    setPending('Saving…')
    setError('')
    try {
      await save(draft)
      saved(draft)
    } catch (err) {
      setError(err.message)
      setDenied(err instanceof AccessError)
    } finally { setPending('') }
  }

  async function signIn() {
    setPending('Connecting…')
    try {
      if (await reconnect()) {
        setDenied(false)
        setError('')
      }
    } catch (err) { setError(err.message) }
    finally { setPending('') }
  }

  function addToPractice(exerciseDraft) {
    const entry = { id: crypto.randomUUID(), exerciseId: exerciseDraft.id }
    update({ entries: [...draft.entries, entry] })
    setInlineExercise(null)
    setError('')
    setDenied(false)
    setConfirmation(`${exerciseDraft.name.trim()} ${demo ? 'added to the demo' : 'saved to your library'} and added to this practice.`)
  }

  return <>
  <dialog className="creator" ref={dialog} aria-label={`New ${kind}`}
    onCancel={e => { e.preventDefault(); if (!pending) close() }}>
    <form onSubmit={submit}>
      <div className="form-heading row between">
        <div>
          <h2>New {kind}</h2>
          <small><FileSpreadsheet />{demo ? 'Demo only · Changes disappear when you exit' : `Save to ${book.name}`}</small>
        </div>
        <button type="button" className="icon" disabled={!!pending} onClick={close} aria-label="Close form"><X /></button>
      </div>
      <fieldset className="form-fields" disabled={!!pending}>
        <label>{exercise ? 'Exercise' : 'Practice'} name *
          <input required pattern=".*\S.*" title="Enter a name" value={draft.name}
            placeholder={exercise ? 'e.g. Triangle passing' : 'e.g. Tuesday serve receive'}
            onChange={e => update({ name: e.target.value })} />
        </label>
        {exercise ? <ExerciseFields {...{ draft, update, icons, demo }} />
          : <PracticeFields {...{ draft, update, icons, confirmation }} exercises={book.data.exercises}
              createExercise={setInlineExercise} />}
      </fieldset>
      <div className="form-footer">
        {(error || expired) && <div className="form-error" role="alert">
          {error || 'Your Google session expired. Reconnect to save your draft.'}
        </div>}
        <div className="row">
          <button type="button" className="text-button" onClick={close} disabled={!!pending}>Cancel</button>
          {(expired || denied) && <button type="button" className="button" disabled={!!pending} onClick={signIn}>Reconnect</button>}
          {!expired && <button type="submit" className="button primary" disabled={!!pending}>
            {pending ? <><LoaderCircle className="spin" />{pending}</> : `${demo ? 'Add' : 'Save'} ${kind}`}
          </button>}
        </div>
      </div>
    </form>
  </dialog>
  {inlineExercise && <CreateForm kind="exercise" category={inlineExercise.category} initialName={inlineExercise.name}
    {...{ icons, book, connection, save, reconnect }} close={() => setInlineExercise(null)} saved={addToPractice} />}
  </>
}
