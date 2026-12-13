import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, BookOpen, Download, LoaderCircle, LockKeyhole, X } from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans'
import './styles.css'
import serve from './serve.svg'
import triangle from './triangle.svg'
import Viewer, { Modal, sections } from './Viewer.jsx'
import { AccessError, authorize, loadGoogle, pickFile, readSheet } from './google.js'
import { parseWorkbook } from './workbook.js'
import { sample } from './sample.js'

const settings = {
  clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
  apiKey: import.meta.env.VITE_GOOGLE_API_KEY || '',
}

function DriveLogo() {
  return <svg viewBox="0 0 24 22" aria-hidden="true">
    <path fill="#0066da" d="M4 21 0 14l4-7 4 7z"/>
    <path fill="#00ac47" d="M0 14 8 0h8L8 14z"/>
    <path fill="#ea4335" d="M20 21 16 14l4-7 4 7z"/>
    <path fill="#00832d" d="M8 0h8l-4 7z"/>
    <path fill="#ffba00" d="m16 0 8 14h-8L12 7z"/>
    <path fill="#2684fc" d="M4 21h16l-4-7H8z"/>
  </svg>
}

function Template() {
  return <a className="button template" href="./sideout-template.xlsx" download><Download />Download template</a>
}

function Home({ connect, demo, busy, reconnect }) {
  return <main className="container home">
    <section className="hero">
      <img className="serve" src={serve} alt="" />
      <div className="intro">
        <div className="eyebrow">Volleyball planner</div>
        <h1>Your practice<br /><span>playbook.</span></h1>
        <p>Open a Google Sheet to browse your exercises, practice plans, and training history.</p>
        <div className="row ctas">
          <button className="button primary" disabled={busy} onClick={connect}>
            <DriveLogo />{reconnect ? 'Reconnect' : 'Open from Drive'}
          </button>
          <Template />
        </div>
        <small><LockKeyhole />Read-only mode. Your files stay unchanged.</small>
      </div>
    </section>
    <section className="preview">
      <div className="row between"><h2>Explore the demo</h2><span>No sign-in required</span></div>
      <div className="demo-grid">
        {sections.map(({ title, key, description, icon: Icon }) =>
          <button key={key} className={`demo-card ${key}`} disabled={busy} onClick={() => demo(key)}>
            <span className="tile"><Icon /></span>
            <span><strong>{title}</strong><small>{description}</small></span><ArrowRight />
          </button>)}
      </div>
    </section>
  </main>
}

function Guide({ close, config, configure, needsSetup }) {
  return <Modal title={needsSetup ? 'Connect Google Drive' : 'Setup guide'} close={close}>
    {needsSetup && <p>Google access hasn’t been configured yet. You can try the demo without setting up Google.</p>}
    <h3>1. Prepare a Google Sheet</h3>
    <p>Download the example workbook. In a new Google Sheet, choose <b>File → Import → Upload</b> and replace the blank spreadsheet. Keep the sheet private.</p>
    <Template />
    <h3>2. Configure Google access</h3>
    {configure ? <>
      <p>In one <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">Google Cloud project</a>, enable Sheets, Drive, and Google Picker APIs. Set up OAuth and add your account as a test user. See the README for details.</p>
      <p>Use this authorized JavaScript origin: <code>{location.origin}</code></p>
      <form onSubmit={event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        configure({ clientId: fields.get('clientId').trim(), apiKey: fields.get('apiKey').trim() })
      }}>
        <label>Web OAuth client ID
          <input required name="clientId" defaultValue={config.clientId} pattern="[0-9]+\x2d[A-Za-z0-9\x2d]+\.apps\.googleusercontent\.com"
            placeholder="…apps.googleusercontent.com" title="Enter your full Google Web client ID" />
        </label>
        <label>Restricted Google Picker API key
          <input required name="apiKey" defaultValue={config.apiKey} pattern="AIza\S+" placeholder="AIza…" />
        </label>
        <small>For this tab only. Never enter a client secret.</small>
        <button className="button primary">Use settings</button>
      </form>
    </> : <p>Google access is configured for this viewer.</p>}
    <h3>3. Open from Drive</h3>
    <p>Sign in, then select the Google Sheet. Use Refresh to load changes made in Sheets. This viewer makes no edits.</p>
    <h3>Diagrams and videos</h3>
    <p>Use an HTTPS image or video URL, or paste a private file’s Drive ID in <b>Image Drive ID</b>. Choose <b>Select diagram</b> on its exercise once to grant access. No special folder is needed.</p>
  </Modal>
}

function App() {
  const [config, setConfig] = useState(settings)
  const [guide, setGuide] = useState('')
  const [connection, setConnection] = useState(null)
  const [book, setBook] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [resume, setResume] = useState(null)
  const session = useRef(0)
  const configured = Boolean(config.clientId && config.apiKey)
  const demo = book && !connection

  function reset(message = '', file = null) {
    session.current++
    setBook(null)
    setConnection(null)
    setBusy('')
    setResume(file)
    setError(message)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    if (configured) loadGoogle().catch(() => {})
  }, [config, configured])

  useEffect(() => {
    if (!connection) return
    const timeout = setTimeout(() => reset('Your Google session expired. Reconnect to reopen your sheet.', book?.file),
      Math.max(0, connection.expires - Date.now() - 10000))
    return () => clearTimeout(timeout)
  }, [connection, book])

  async function open(file = null) {
    if (!configured) return setGuide('setup')
    const current = session.current
    let auth = connection
    setError('')
    try {
      if (!auth) {
        setBusy('Connecting to Google…')
        await loadGoogle()
        if (session.current !== current) return
        const result = await authorize(config.clientId)
        if (!result || session.current !== current) return
        auth = { ...result, config }
      }
      if (!file) {
        setBusy('Choose a spreadsheet in Google Drive…')
        file = await pickFile(config, auth.token)
        if (!file || session.current !== current) return
      }
      setBusy('Reading spreadsheet…')
      const data = await readSheet(file.id, auth.token)
      if (session.current !== current) return
      setBook({ data, file, name: file.name })
      setConnection(auth)
      setResume(null)
    } catch (err) {
      if (session.current !== current) return
      if (err instanceof AccessError) reset(err.message)
      else setError(err.message)
    } finally {
      if (session.current === current) setBusy('')
    }
  }

  function preview(tab) {
    const data = parseWorkbook(sample)
    data.exercises[0].imageUrl = triangle
    reset()
    setBook({ tab, data, name: 'Sample playbook' })
  }

  return <>
    <header><div className="container row between">
      <button className="brand" aria-label="Sideout home" onClick={() => reset()}>
        <img src="./mark.svg" alt="" />Sideout
      </button>
      <div className="row header-actions">
        <button className="text-button" onClick={() => setGuide('guide')}><BookOpen />Setup guide</button>
        <span className={`status ${demo ? 'sample' : connection ? 'connected' : ''}`}>
          {demo ? 'Demo mode' : connection ? 'Connected' : 'Not connected'}
        </span>
      </div>
    </div></header>
    {(error || busy) && <div className={`container notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>
      {busy && <LoaderCircle className="spin" />}{error || busy}
      <button className="icon" aria-label={busy ? 'Cancel' : 'Dismiss'} onClick={() => {
        if (busy) session.current++
        setBusy('')
        setError('')
      }}><X /></button>
    </div>}
    {book ? <Viewer key={book.file?.id || 'demo'} book={book} initialTab={book.tab || 'exercises'}
      connection={connection} exit={() => reset()} busy={!!busy} switchFile={() => open()} refresh={() => open(book.file)} />
      : <Home connect={() => open(resume)} demo={preview} busy={!!busy} reconnect={!!resume} />}
    {guide && <Guide close={() => setGuide('')} needsSetup={guide === 'setup'} config={config}
      configure={connection || (settings.clientId && settings.apiKey) ? null : value => {
        setConfig(value)
        setGuide('')
        setError('')
      }} />}
  </>
}

createRoot(document.getElementById('root')).render(<App />)
