import { columns, parseWorkbook } from './workbook.js'
import { planCreate } from './create.js'
import { planRemoval } from './remove.js'

const scope = 'https://www.googleapis.com/auth/drive.file'
const sheetType = 'application/vnd.google-apps.spreadsheet'
export const imageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']

function script(src) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = src
    tag.async = true
    tag.onload = resolve
    tag.onerror = () => {
      tag.remove()
      reject(new Error('Could not load Google. Check your connection and allow Google scripts, then try again.'))
    }
    document.head.append(tag)
  })
}

let ready
export function loadGoogle() {
  ready ??= Promise.all([
    window.google?.accounts || script('https://accounts.google.com/gsi/client'),
    window.gapi || script('https://apis.google.com/js/api.js'),
  ]).then(() => new Promise((resolve, reject) => {
    const failed = () => reject(new Error('Google Picker could not start. Check your connection and try again.'))
    window.gapi.load('picker', { callback: resolve, onerror: failed, timeout: 15000, ontimeout: failed })
  })).catch(error => {
    ready = undefined
    throw error
  })
  return ready
}

export function authorize(clientId) {
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback(response) {
        if (!response.access_token || !response.scope?.split(' ').includes(scope)) {
          reject(new Error('Google did not grant file access. Reconnect and allow access to the files you select.'))
        } else {
          resolve({ token: response.access_token, expires: Date.now() + Number(response.expires_in) * 1000 })
        }
      },
      error_callback(error) {
        if (error.type === 'popup_closed') resolve(null)
        else reject(new Error('Google sign-in could not open. Allow pop-ups for this site and try again.'))
      },
    })
    client.requestAccessToken({ prompt: 'select_account' })
  })
}

export function pickFile(config, token, image = false) {
  return new Promise((resolve, reject) => {
    const picker = window.google.picker
    const view = new picker.DocsView(image ? picker.ViewId.DOCS : picker.ViewId.SPREADSHEETS)
      .setIncludeFolders(true)
      .setMimeTypes(image ? imageTypes.join(',') : sheetType)
    const dialog = new picker.PickerBuilder()
      .setAppId(config.clientId.split('-')[0])
      .setDeveloperKey(config.apiKey)
      .setOAuthToken(token)
      .setOrigin(window.location.origin)
      .setTitle(image ? 'Select the diagram referenced in the sheet' : 'Open a volleyball spreadsheet')
      .addView(view)
      .setCallback(result => {
        if (![picker.Action.PICKED, picker.Action.CANCEL, 'error'].includes(result.action)) return
        dialog.dispose()
        if (result.action === picker.Action.PICKED) resolve(result.docs[0])
        if (result.action === picker.Action.CANCEL) resolve(null)
        if (result.action === 'error') reject(new Error('Picker failed. Check the API key, website restrictions and Google Picker API.'))
      })
      .build()
    dialog.setVisible(true)
  })
}

export class AccessError extends Error {}

// Only Google's APIs receive a token; URLs from spreadsheet cells never do.
async function request(url, token, body, contentType = 'application/json') {
  let response
  try {
    const headers = { Authorization: `Bearer ${token}` }
    if (body) headers['Content-Type'] = contentType
    response = await fetch(url, { method: body ? 'POST' : 'GET', body, headers, cache: 'no-store' })
  } catch {
    throw new Error(body ? 'Google did not confirm the change. Check your internet connection before retrying.'
      : 'Could not reach Google. Check your internet connection and try again.')
  }
  if (response.status === 401) throw new AccessError('Your session expired. Reconnect to Google to continue.')
  if (response.status === 403 || response.status === 404) {
    if (body) throw new AccessError('Google denied the save. Check that this account can edit the spreadsheet and use Drive.')
    throw new AccessError('File unavailable. Check the account, file permissions and enabled APIs, or select the file again.')
  }
  if (!response.ok) throw new Error(`Google could not ${body ? 'save' : 'load'} this file (${response.status}). Try again later.`)
  return response
}

const spreadsheetUrl = id => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}`

async function snapshot(fileId, token) {
  const base = spreadsheetUrl(fileId)
  const metadata = await (await request(`${base}?fields=sheets(properties(sheetId,title,gridProperties(columnCount)))`, token)).json()
  const sheetIds = Object.fromEntries(metadata.sheets.map(({ properties }) => [properties.title, properties.sheetId]))
  const names = Object.keys(columns).filter(name => Object.hasOwn(sheetIds, name))
  if (!names.includes('Exercises')) throw new Error('No Exercises tab found. Choose a compatible Google Sheet or import the template first.')
  const query = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE' })
  for (const name of names) query.append('ranges', `'${name}'`)
  const data = await (await request(`${base}/values:batchGet?${query}`, token)).json()
  const tabs = Object.fromEntries(names.map((name, i) => [name, data.valueRanges[i].values || []]))
  const exerciseWidth = metadata.sheets.find(sheet => sheet.properties.title === 'Exercises').properties.gridProperties?.columnCount
  return { tabs, sheetIds, exerciseWidth }
}

export async function readSheet(fileId, token) {
  return parseWorkbook((await snapshot(fileId, token)).tabs)
}

// Reuse a completed private upload if the subsequent Sheets request fails.
const uploads = new WeakMap()

async function uploadImage(file, token) {
  if (!imageTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, GIF, WebP or AVIF file up to 5 MB.')
  }
  const boundary = crypto.randomUUID()
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    JSON.stringify({ name: file.name, mimeType: file.type }),
    `\r\n--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`, file, `\r\n--${boundary}--\r\n`,
  ])
  const response = await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    token, body, `multipart/related; boundary=${boundary}`)
  const { id } = await response.json()
  if (!id) throw new Error('Google Drive did not return an image ID. Please retry.')
  uploads.set(file, id)
  return id
}

export async function saveToSheet(fileId, token, draft) {
  const source = await snapshot(fileId, token)
  let imageId = draft.file && uploads.get(draft.file)
  if (draft.file && !imageId) {
    // Validate headers and input before creating a separate Drive file.
    planCreate(source, draft, 'pending')
    imageId = await uploadImage(draft.file, token)
  }
  const { requests, data } = planCreate(source, draft, imageId)
  if (requests.length) {
    await request(`${spreadsheetUrl(fileId)}:batchUpdate`, token, JSON.stringify({ requests }))
  }
  return data
}

export async function removeFromSheet(fileId, token, section, item) {
  const source = await snapshot(fileId, token)
  const { requests, data } = planRemoval(source, section, item)
  await request(`${spreadsheetUrl(fileId)}:batchUpdate`, token, JSON.stringify({ requests }))
  return data
}

export async function readImage(fileId, token) {
  const response = await request(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, token)
  const file = await response.blob()
  if (!imageTypes.includes(file.type)) throw new Error('Use a PNG, JPEG, GIF, WebP or AVIF file for this diagram.')
  return file
}
