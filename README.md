# Sideout — volleyball practice planner

Sideout lets you build an exercise library and plan practices on a phone or computer. Open an existing private Google Sheet and save changes directly to it. **History** shows completed sessions; use **Refresh** to see changes from other devices.

## Create exercises and practices

1. Choose **Open from Drive**, sign in and select your spreadsheet. Use an account with edit access. The filename appears inside each form.
2. Under **Exercises → New exercise**, enter a name. Choose Volleyball, Workout or Warmup and tap any relevant targets, gyms or equipment. For an exact player count, enter just **Players**; for a range, also enter **Max. players**. Add optional instructions, media and repetitions. Choose **Save exercise**, then **Add another** to continue in the same category.
3. Under **Practices → New practice**, name the session. Search or filter the library, tap an exercise to add it, and tap again to repeat it. Use the arrows to reorder the list or × to remove a single occurrence. Add optional training notes and choose **Save practice**. Expand the saved practice to see its list and notes.

Missing an exercise while planning? Tap **New exercise** inside the practice form. Your search text and category are carried over. Saving the exercise adds it to the library immediately and puts it at the end of your draft. It stays in the library even if you later cancel the practice.

Sideout generates IDs and positions. A practice and all of its entries are appended together in one Google Sheets batch. Text is saved literally, including text beginning with `=`. The form stays open on failure: reconnect if prompted and retry the same draft. Do not reload the page or close the form if you want to keep unsaved work. On retry, the app checks the draft ID against the sheet before appending.

## Remove individual records

Every removal asks for confirmation. Sideout checks the latest sheet by ID before writing. If the record has changed, refresh and review it first.

- **Exercises:** choose **Delete** on an unused exercise to delete its row. For exercises used in saved practices, **Remove** hides the exercise from the library and new practice picker while keeping its details in past and planned sessions. The app adds a `Retired` column when needed and sets it to `TRUE`. No Drive images are deleted.
- **Practices:** expand a practice and choose **Delete practice**. This deletes the practice, its notes and all its list entries together, including its History appearance if dated. Other practices and library exercises are kept.
- **History:** expand a session and choose **Remove from history**. This clears only that practice’s completion date and time. The practice, exercise order and notes remain available in Practices.

## Try it locally

Install Node.js 24 LTS. Open PowerShell in the project folder and run:

```powershell
npm ci
npm run dev
```

Open the localhost URL printed by Vite (normally `http://localhost:5173`). Leave PowerShell running. Stop the server with Ctrl+C. Do not open `index.html` directly.

Choose any card under **Explore the demo**. Try both forms without Google setup. Demo changes are kept only in memory and disappear on exit or reload. Private uploads require a connected sheet. To test the built version under a repository path:

```powershell
npm test
npm run build
npm run preview -- --base=/volleyball_app/ --port 4173 --strictPort
```

Open [the production preview](http://localhost:4173/volleyball_app/). The tests simulate Google responses. Real access requires the next two steps.

## 1. Prepare a private Google Sheet

1. Click **Download template** in Sideout. This generates an example workbook with all three tabs and sample rows. The demo diagram is local to the demo, not embedded in the workbook.
2. Open [a new blank Google Sheet](https://sheets.new/). Choose **File → Import → Upload**, pick `sideout-template.xlsx`, and choose **Replace spreadsheet** in this **blank** spreadsheet. Rename it. Keep sharing **Restricted**. Picker expects a native Google Sheet, not an Excel file in Drive.
3. In **File → Settings**, choose the Prague time zone. Test with the sample rows, or clear rows 2 onward in all three tabs for an empty workbook. Keep the tab names and headers. You only need to do this once.

Already have a compatible Google Sheet? Skip the import. For reading, a single `Exercises` tab with `Name` and `Category` in row 1 is enough. For writing, use the template headers, including `Exercise ID`. A blank tab receives its headers on first save. Missing `Practices` and `Practice Exercises` tabs are created on the first practice save in the same spreadsheet. Existing exercises need unique IDs to be selectable in practices.

## 2. Set up Google access once

Use the **same Google Cloud project** for every step below. You need a browser client ID and a restricted Picker API key, not a client secret or service account.

1. In the [Google Cloud console](https://console.cloud.google.com/), create or select a project. In **APIs & Services → Library**, enable **Google Sheets API**, **Google Drive API** and **Google Picker API**.
2. In **Google Auth Platform → Branding**, get started and enter the app name and your contact email. Choose **External** for a personal Google account. Under **Audience**, leave it in **Testing** and add your Google email as a test user. If you use a Workspace-only internal app, follow your organization’s policies instead.
3. Under **Data Access → Add or remove scopes**, select `https://www.googleapis.com/auth/drive.file`. This scope covers files selected with Picker and files created by the app, not every file in Drive. It supports adding rows and uploading private diagrams. No broader scope is needed.
4. Under **Clients → Create client**, choose **Web application**. Add each **Authorized JavaScript origin** you will actually use, for example `http://localhost:5173`, `http://localhost:4173` and `https://YOUR-USERNAME.github.io`. Do not include a path, trailing slash or `/<repository>/`. The popup token flow needs no redirect URI. Copy the full ID ending in `.apps.googleusercontent.com`. The app derives the Picker project number from the numeric prefix.
5. In **APIs & Services → Credentials → Create credentials → API key**, restrict the key to **Websites**. Add the corresponding allowed referrers, e.g. `http://localhost:5173/*`, `http://localhost:4173/*` and `https://YOUR-USERNAME.github.io/*`. Under **API restrictions**, restrict it to **Google Picker API**. Save and copy the key. Allow a few minutes for changes to propagate.
6. In Sideout, open **Setup guide**, enter the client ID and restricted API key, then choose **Use settings**. The form only keeps them in memory until the tab reloads. For repeat use, instead create `.env.local` in the project root, enter these two values and restart the development server or rebuild:

   ```dotenv
   VITE_GOOGLE_CLIENT_ID=YOUR_WEB_CLIENT_ID
   VITE_GOOGLE_API_KEY=YOUR_RESTRICTED_PICKER_API_KEY
   ```

   Vite embeds these browser settings in the public bundle. Never put secrets, private spreadsheet IDs, Google access tokens or user data in these settings or in the repository. `.env.local` is ignored by Git.
7. Click **Open from Drive**, choose your test account, allow access, then select the private sheet. On a phone, open the HTTPS deployment and select the **same** sheet. No additional copy is needed. **Switch sheet** changes files. **Disconnect** clears the viewer’s session; it does not sign you out of Google or revoke the app’s file grants. Tokens and sheet contents are kept in memory only. After expiry, use **Reconnect** or select the sheet again.

## Spreadsheet layout

Row 1 is the header. Columns can be reordered. Use plain text for IDs, ranges, links and instructions. For multiple values in a cell use commas, e.g. `Karlin, Hostivar`.

- **Exercises:** `Exercise ID`, `Name`, `Category` (`Volleyball`, `Workout` or `Warmup`), `Description`, `Targets`, `Equipment`, `People needed` (e.g. `6` or `4–8`), `Space needed`, `Suitable gyms`, `Default repetitions`, `Image Drive ID`, `Image URL`, `Video URL`. Keep IDs unique and stable, e.g. `E1`. For warmups, use `Default repetitions` for a count or duration (e.g. `2 × 20 seconds`). Blank equipment means none for workouts and warmups.
- **Practices:** `Practice ID`, `Name`, `Actual session`, `Training notes`. Use a Sheets date/time in Prague local time or text like `2026-06-18 18:30`. ISO times with an offset are converted to Prague time. Leave planned practices undated. History shows recognized dates newest first.
- **Practice Exercises:** `Entry ID`, `Practice ID`, `Exercise ID`, `Position`. Use one row per entry with a numeric position. To repeat a drill, use a different entry ID and position with the same exercise ID. A missing exercise is shown in its place. Expand a practice to see its order and notes.

### Diagrams and videos

Each exercise can have a diagram, a video link, both or neither. Use plain URLs rather than embedded images, smart chips, `IMAGE()` or a hyperlink with a label.

- **Upload a private diagram:** choose a PNG, JPEG, WebP, GIF or AVIF file up to 5 MB in the exercise form. On save, Sideout uploads it to your Google Drive and stores the new file ID in the spreadsheet. A diagram upload is separate from a spreadsheet write. If the upload succeeds but the sheet rejects the save, retrying with the same attachment reuses the uploaded file. Abandoning the draft may leave that private file in Drive.
- **Existing private diagram:** keep sharing **Restricted**. Paste the Drive link or ID into the diagram field. Use **Select diagram** on the saved exercise when prompted. Selecting a spreadsheet does not grant access to referenced files. The app fetches image bytes with authorization, without publishing the image.
- **External diagram:** use a direct, accessible HTTPS image link in `Image URL`. The browser contacts that host when it loads the preview. A private Drive ID takes precedence. Tap the diagram to enlarge it.
- **Video:** put an HTTPS link in `Video URL`. **Watch video** opens the source in another tab. A private source still requires access there. Broken media does not prevent reading the instructions.

## GitHub Pages

[Open Sideout](https://viktoria-hurtisova.github.io/volleyball-planner/). Under **Settings → Pages → Build and deployment**, use **GitHub Actions**. The workflow in `.github/workflows/pages.yml` tests each push to `main`, builds the app and publishes only `dist/`. Keep personal data out of the public repository, including `public/` and the fictional sample rows in `src/sample.js`.

The demo works without Google settings. To preconfigure Drive access, authorize `https://viktoria-hurtisova.github.io` as a JavaScript origin and `https://viktoria-hurtisova.github.io/*` as a key referrer. Add `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_API_KEY` as **repository variables** in **Settings → Secrets and variables → Actions → Variables**. Both values are public in the deployed website. Then choose **Actions → Deploy Sideout to GitHub Pages → Run workflow** on `main`. Spreadsheet edits need no rebuild.

## Troubleshooting

- **Sign-in fails:** use a normal browser, allow pop-ups and verify the exact scheme, host and port shown in Setup guide. `localhost` and `127.0.0.1` are different origins.
- **Picker is unavailable:** check that the key and OAuth client belong to the same project, the Picker API is enabled and the website restrictions include your current origin.
- **Nothing appears:** verify the Google account, native Sheets format, exact tab names and row 1 headers. Select the file again if permissions changed. If offline, reconnect and refresh.
- **Missing private image:** select the file itself, not its parent folder. Check its ID, file type and the signed-in account. Images inserted directly into Sheets cells are not returned by the Sheets values API.
