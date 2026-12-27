# PocketLedger — Simple Offline-First Expense Tracker (Android PWA)

A clean, zero-dependency installable web app (PWA) designed to replace manual Excel expense logging on Android — **no Android Studio, no Node.js, and no account required**.

All your data stays **100% locally on your device** (IndexedDB), and Excel `.xlsx` / `.xls` / `.csv` import & export work completely offline using the bundled SheetJS library (`vendor/xlsx.full.min.js`).

## Features
- **Quick Entry (`+` button):** Log expenses or income in seconds with quick-amount chips, category icons, payment method tags (UPI, Cash, Card, Bank Transfer, Wallet), date shortcuts, and **Save & +1**.
- **Smart Excel & CSV Import:** Works with almost any existing spreadsheet — multi-sheet picker, automatic header detection, column mapper, separate Debit/Credit column support, `DD/MM/YYYY` & `MM/DD/YYYY` date handling, and duplicate row skipping.
- **Rich Excel Export:** Exports a clean 3-sheet `.xlsx` workbook (`Transactions`, `Monthly Summary`, and `Category Summary`), plus `.csv` export and a downloadable starter template.
- **Search & Filter History:** Filter by month or all time, type (Income/Expense), category, payment method, or text search — grouped by date with daily net totals and filtered Excel export.
- **Charts & Insights:** Interactive Category Donut chart, Daily Spending Trend line chart, 6-Month Income vs Expense bar chart, and Payment Method breakdown.
- **Monthly Budgets:** Overall monthly cap with safe daily spend estimate, plus per-category budget limits with color-coded warnings.
- **Full Customization:** Multiple currencies (`₹`, `$`, `€`, `£`, `AED`, `¥`, etc.), Light/Dark/Auto theme, custom categories & payment methods, and JSON backup/restore.

## 1. Run Locally on Windows (No Install Required)
Open PowerShell inside this folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-server.ps1
```

Then open **http://localhost:8080** in Chrome or Edge.

## 2. Install as an App on Your Android Phone (Free, 2 Minutes)
Android Chrome requires **HTTPS** to install a PWA to your home screen with offline support. Easiest free ways:

- **Option A — Netlify Drop (fastest, no account tricks):**
  1. Go to https://app.netlify.com/drop
  2. Drag and drop this entire folder (`d:\Anti Gravity`).
  3. Open the `https://...netlify.app` link on your Android phone in **Chrome**.
  4. Tap the **Install** banner (or Chrome `⋮` menu → **Add to Home screen / Install app**).

- **Option B — GitHub Pages:**
  1. Upload these files to a GitHub repository.
  2. Go to **Settings → Pages → Deploy from branch (`main`, `/root`)**.
  3. Open your GitHub Pages HTTPS URL on Android Chrome and tap **Install app**.

## 3. Build a Standalone Offline `.apk` (No Android Studio Required!)
This folder now includes a native Android WebView wrapper (`android/`) and a GitHub Actions workflow (`.github/workflows/build-apk.yml`) that compiles a **100% standalone offline `PocketLedger.apk`** on GitHub's cloud servers:

- **Native Android Excel Import:** Uses Android's real file picker (`<input type="file">`) for `.xlsx`, `.xls`, `.csv`, and `.json`.
- **Native Android Excel Export:** Saves exported `.xlsx`, `.csv`, and `.json` files directly to **`Downloads/PocketLedger/`**.
- **Offline ES Modules + IndexedDB:** Serves bundled files via `WebViewAssetLoader` (`https://appassets.androidplatform.net/`).
- **Android Back Button:** Closes open popups or returns to Home before exiting.

### Steps to Get Your `PocketLedger.apk` (~5 minutes, Free)
1. Sign in at **https://github.com** and create a new **Private** repository (e.g., `pocketledger`).
2. Click **uploading an existing file** and upload these items from `d:\Anti Gravity`:
   - Files: `index.html`, `styles.css`, `manifest.json`, `sw.js`
   - Folders: `js/`, `vendor/`, `icons/`, `android/`
   *(Note: browser drag-and-drop often skips hidden `.github` folders, so add the workflow in Step 3.)*
3. In the repo, click **Add file → Create new file**, type the filename:
   ```
   .github/workflows/build-apk.yml
   ```
   Paste the contents of `d:\Anti Gravity\.github\workflows\build-apk.yml` and click **Commit changes**.
4. Open the **Actions** tab → click **Build Android APK** → wait ~2–3 minutes for the green checkmark.
5. Scroll to **Artifacts** and download **`PocketLedger-APK`** (a `.zip` containing **`PocketLedger.apk`**).
6. Transfer `PocketLedger.apk` to your Android phone, tap it, allow **Install unknown apps** if prompted, and install!

## 4. Move Your Existing Excel Sheet Into the App
1. Copy your `.xlsx` or `.csv` expense sheet to your phone (or open the app on PC first).
2. Tap the **Upload** icon in the top-right (or **Import Excel** on the Home/Data screen).
3. Select your file, confirm the matched columns (Date, Amount or Debit/Credit, Category, Type, Payment Method, Note), and tap **Import Rows**.
4. Whenever you want your data back in Excel, tap **Export .xlsx**.

## Project Structure
```
index.html          App shell & navigation
styles.css          Mobile-first design system (Light + Dark mode)
manifest.json       Android PWA manifest & shortcuts
sw.js               Offline-first Service Worker
js/config.js        Categories, currencies, icons, date helpers
js/db.js            IndexedDB local database wrapper
js/excel.js         Offline Excel (.xlsx/.xls/.csv) import/export engine
js/charts.js        Zero-dependency SVG charts
js/app.js           SPA views, modals & interactions
vendor/xlsx.full.min.js  Bundled SheetJS (works offline)
icons/              App icons (SVG + PNG + maskable PNG)
start-server.ps1    One-command local PowerShell server
```
