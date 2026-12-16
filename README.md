# Sideout — read-only volleyball viewer

Sideout displays a private Google Sheet on a phone or computer. The **Exercises**, **Practices** and **History** views share the same data. The app does not create, modify, upload or delete files. Make changes in Google Sheets and click **Refresh** to see them.

## Try it locally

Install Node.js 24 LTS. Open PowerShell in the project folder and run:

```powershell
npm ci
npm run dev
```

Open the localhost URL printed by Vite (normally `http://localhost:5173`). Leave PowerShell running. Stop the server with Ctrl+C. Do not open `index.html` directly.

Choose any card under **Explore the demo**. The sample data and example diagram are fictional and local; no Google setup is needed. To test the built version under a repository path:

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

Already have a compatible Google Sheet? Skip the import. A single `Exercises` tab with `Name` and `Category` in row 1 is enough for a first test. The other two tabs are optional.

## 2. Set up Google access once

Use the **same Google Cloud project** for every step below. You need a browser client ID and a restricted Picker API key, not a client secret or service account.

1. In the [Google Cloud console](https://console.cloud.google.com/), create or select a project. In **APIs & Services → Library**, enable **Google Sheets API**, **Google Drive API** and **Google Picker API**.
2. In **Google Auth Platform → Branding**, get started and enter the app name and your contact email. Choose **External** for a personal Google account. Under **Audience**, leave it in **Testing** and add your Google email as a test user. If you use a Workspace-only internal app, follow your organization’s policies instead.
3. Under **Data Access → Add or remove scopes**, select `https://www.googleapis.com/auth/drive.file`. This scope covers files selected with Picker, not every file in Drive. Google’s consent screen can mention editing and deleting selected files. The permission itself allows those actions; **this version only uses GET requests to read sheet data and diagram bytes**.
4. Under **Clients → Create client**, choose **Web application**. Add each **Authorized JavaScript origin** you will actually use, for example `http://localhost:5173`, `http://localhost:4173` and `https://YOUR-USERNAME.github.io`. Do not include a path, trailing slash or `/<repository>/`. The popup token flow needs no redirect URI. Copy the full ID ending in `.apps.googleusercontent.com`. The app derives the Picker project number from the numeric prefix.
5. In **APIs & Services → Credentials → Create credentials → API key**, restrict the key to **Websites**. Add the corresponding allowed referrers, e.g. `http://localhost:5173/*`, `http://localhost:4173/*` and `https://YOUR-USERNAME.github.io/*`. Under **API restrictions**, restrict it to **Google Picker API**. Save and copy the key. Allow a few minutes for changes to propagate.
6. In Sideout, open **Setup guide**, enter the client ID and restricted API key, then choose **Use settings**. The form only keeps them in memory until the tab reloads. For repeat use, instead create `.env.local` in the project root, enter these two values and restart the development server or rebuild:

   ```dotenv
   VITE_GOOGLE_CLIENT_ID=YOUR_WEB_CLIENT_ID
   VITE_GOOGLE_API_KEY=YOUR_RESTRICTED_PICKER_API_KEY
   ```

   Vite embeds these browser settings in the public bundle. Never put secrets, private spreadsheet IDs, Google access tokens or user data in these settings or in the repository. `.env.local` is ignored by Git.
7. Click **Open from Drive**, choose your test account, allow access, then select the private sheet. On a phone, open the HTTPS deployment and select the **same** sheet. No additional copy is needed. **Switch sheet** changes files. **Disconnect** clears the viewer’s session; it does not sign you out of Google or revoke the app’s file grants. Tokens and sheet contents are kept in memory only. After expiry, use **Reconnect** or select the sheet again.

## What the viewer reads

Row 1 is the header. Columns can be reordered. Use plain text for IDs, ranges, links and instructions. For multiple values in a cell use commas, e.g. `Karlin, Hostivar`.

- **Exercises:** `Exercise ID`, `Name`, `Category` (`Volleyball`, `Workout` or `Warmup`), `Description`, `Targets`, `Equipment`, `People needed` (e.g. `6` or `4–8`), `Space needed`, `Suitable gyms`, `Default repetitions`, `Image Drive ID`, `Image URL`, `Video URL`. Keep IDs unique and stable, e.g. `E1`. For warmups, use `Default repetitions` for a count or duration (e.g. `2 × 20 seconds`). Blank equipment means none for workouts and warmups.
- **Practices:** `Practice ID`, `Name`, `Actual session`, `Training notes`. Use a Sheets date/time in Prague local time or text like `2026-06-18 18:30`. ISO times with an offset are converted to Prague time. Leave planned practices undated. History shows recognized dates newest first.
- **Practice Exercises:** `Entry ID`, `Practice ID`, `Exercise ID`, `Position`. Use one row per entry with a numeric position. To repeat a drill, use a different entry ID and position with the same exercise ID. A missing exercise is shown in its place. Expand a practice to see its order and notes.

### Diagrams and videos

Each exercise can have a diagram, a video link, both or neither. Use plain URLs rather than embedded images, smart chips, `IMAGE()` or a hyperlink with a label.

- **Private diagram:** upload a PNG, JPEG, WebP, GIF or AVIF manually to any Drive folder. A dedicated folder is optional. Keep sharing **Restricted**. Use **Copy link** and paste the Drive file link into `Image Drive ID`, or paste just the ID (the part between `/d/` and `/view`). Select the matching image with **Select diagram** on the exercise when prompted. Selecting the spreadsheet does not grant access to referenced files. Once granted, access normally persists for that Google account and app. A different account needs its own permission. The viewer fetches image bytes from Drive with authorization, without publishing the image.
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
