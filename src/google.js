import { columns, parseWorkbook } from './workbook.js'

const scope = 'https://www.googleapis.com/auth/drive.file'
const sheetType = 'application/vnd.google-apps.spreadsheet'
const imageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']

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
async function get(url, token) {
  let response
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  } catch {
    throw new Error('Could not reach Google. Check your internet connection and try again.')
  }
  if (response.status === 401) throw new AccessError('Your session expired. Reconnect to Google to continue.')
  if (response.status === 403 || response.status === 404) {
    throw new AccessError('File unavailable. Check the account, file permissions and enabled APIs, or select the file again.')
  }
  if (!response.ok) throw new Error(`Google could not load this file (${response.status}). Try again later.`)
  return response
}

export async function readSheet(fileId, token) {
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(fileId)}`
  const metadata = await (await get(`${base}?fields=sheets(properties(title))`, token)).json()
  const titles = metadata.sheets.map(sheet => sheet.properties.title)
  const names = Object.keys(columns).filter(name => titles.includes(name))
  if (!names.includes('Exercises')) throw new Error('No Exercises tab found. Choose a compatible Google Sheet or import the template first.')
  const query = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE' })
  for (const name of names) query.append('ranges', `'${name}'`)
  const data = await (await get(`${base}/values:batchGet?${query}`, token)).json()
  return parseWorkbook(Object.fromEntries(names.map((name, i) => [name, data.valueRanges[i].values || []])))
}

export async function readImage(fileId, token) {
  const response = await get(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, token)
  const file = await response.blob()
  if (!imageTypes.includes(file.type)) throw new Error('Use a PNG, JPEG, GIF, WebP or AVIF file for this diagram.')
  return file
}
