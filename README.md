# PrintLayout Studio

**A locally hosted PDF N-up and booklet imposition tool — free and open source under the MIT License.**

PrintLayout Studio is a small web application that runs entirely on your own computer. You open a PDF,
decide how its pages should sit on a physical sheet — several pages per sheet (N-up), or pages reordered
so the printed sheets fold into a real booklet (imposition) — preview every sheet front and back, and
export a print-ready PDF that keeps the original vector content.

- **Open source:** MIT License, see [LICENSE](LICENSE). You may read, copy, modify and redistribute it.
- **Local only:** the server binds to `127.0.0.1`, there is no account, no database and no cloud. Your PDFs never leave the machine.
- **Author:** [Syed Hamza](https://github.com/Syed-Hamza13) — [@Syed-Hamza13 on GitHub](https://github.com/Syed-Hamza13).
- **Repository:** <https://github.com/Syed-Hamza13/PrintLayout-Studio> · [Issues](https://github.com/Syed-Hamza13/PrintLayout-Studio/issues) · [Releases](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases)
- **Version:** 1.0.0

> **Windows users (No Node.js required):** Download from the [Latest Release (v1.0.0)](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest):
> - **Windows Setup Installer:** [PrintLayout-Studio-Setup.exe](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest/download/PrintLayout-Studio-Setup.exe) (Desktop & Start Menu shortcuts)
> - **Windows Portable Folder:** [PrintLayout-Studio-Portable.zip](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest/download/PrintLayout-Studio-Portable.zip) (extract & run `PrintLayout-Studio.exe` anywhere)

---

## Interface preview

![PrintLayout Studio main workspace showing a 20-page PDF in 4-per-side folded quarto booklet mode (Sheet 1 front: P5 and P4 rotated 180 degrees on the top row, P8 and P1 upright on the bottom row), saved templates panel, 3D Fold and Flip Preview button, and export instructions](client/public/screen-shot-1.png)

*Main imposition workspace — saved templates on the left, live front-sheet 2×2 folded quarto preview in the centre, and quick template apply, PDF generation, and step-by-step print instructions on the right.*

![PrintLayout Studio back-side sheet preview on Sheet 3 of 3 showing P19 rotated 180 degrees and P18 upright paired with automatic blank padding cells, corner notification badge, and sheet strip thumbnails](client/public/screen-shot-2.png)

*Back-side sheet preview (`Sheet 3 of 3`) — automatic blank-cell padding on partial final signatures, collapsible corner layout notices, and bottom sheet strip navigation.*

---

## Table of contents

1. [What you can do with it](#what-you-can-do-with-it)
2. [Requirements](#requirements)
3. [Quick start](#quick-start)
4. [First booklet, step by step](#first-booklet-step-by-step)
5. [Feature guide](#feature-guide)
6. [How the booklet maths works](#how-the-booklet-maths-works)
7. [Where everything is in the interface](#where-everything-is-in-the-interface)
8. [Configuration (environment variables)](#configuration-environment-variables)
9. [Project structure](#project-structure)
10. [HTTP API](#http-api)
11. [Development commands](#development-commands)
12. [Tests](#tests)
13. [Sample PDFs](#sample-pdfs)
14. [Troubleshooting](#troubleshooting)
15. [Known limitations](#known-limitations)
16. [Glossary](#glossary)
17. [Contributing](#contributing)
18. [Author and license](#author-and-license)

---

## What you can do with it

| Task | What the app does |
| --- | --- |
| **N-up printing** | Puts 1–100 PDF pages on one physical sheet in a grid you control, with five reading orders. |
| **Booklet / saddle-stitch** | Reorders pages into signatures so that after folding, page 1 is the cover and the last page is the back cover. |
| **Folded quarto & octavo** | Prints 4 pages per side (`2×2` 2-fold quarto) or 8 pages per side (`4×2` 3-fold octavo) with the top row rotated 180°, so folding produces sequential books without cutting first. |
| **Nested booklets (cut & nest)** | Stacks 2, 4, 8 or 16 pages per face as upright spreads you cut apart on dashed section lines and nest outermost-first — the way a press sections a book. |
| **Copies per sheet** | Tiles 2 or 4 identical forms on one sheet with dashed cut lines, so a single pass yields multiple finished copies. |
| **Duplex control** | Long-edge or short-edge turning, back-side rotation control, and separate fronts/backs files for printers without automatic duplex. |
| **Exact preview** | Every sheet is drawn on a canvas before printing — front and back, with margins, gutters and printing marks. |
| **3D Fold & Flip preview** | In booklet mode, watch an animated 3D fold of each physical sheet into a book, then flip through the finished pages in a crisp high-resolution 3D page-turn reader before exporting. |
| **Layout templates** | Save any configured layout, paper size, duplex, and marks setup under a custom name (stored as JSON on the server) and apply it to new PDFs in one click. |
| **Reload-safe session** | Uploaded PDFs and current settings persist across browser page reloads within the tab until you close the tab or click **Remove**. |
| **Vector export** | Pages are copied into a new PDF, not screenshotted, so text stays sharp and the file stays small. |
| **Trim safely** | Page ranges, custom paper sizes, scaling, cropping and bleed/marks for a print shop workflow. |

---

## Requirements

- **For Portable Windows Users:** Just Windows 10/11 and a web browser — download `PrintLayout-Studio-Setup.exe` or `PrintLayout-Studio-Portable.zip` from [Releases](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest) (no Node.js or installation needed).
- **For Developers / Running from Source:**
  - **Node.js 20 or newer** (`"node": ">=20"` in the root [package.json](package.json)). Verified on Node v24.21.0 with npm 11.19.0.
  - **npm** (the project is an npm workspaces monorepo — yarn and pnpm are not configured).
  - A modern desktop browser (Chrome, Edge, Firefox or Safari). The preview uses PDF.js and the Canvas 2D API.
  - Nothing else: no database, no Docker, no native build tools, no internet access at runtime.

---

## Quick start

### Option A — Windows Setup Installer & Portable Folder (Easiest, No Node.js Needed)

1. **Windows Setup Installer (Recommended):** Download [**PrintLayout-Studio-Setup.exe**](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest/download/PrintLayout-Studio-Setup.exe) from [GitHub Releases](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest) and run it — installs cleanly with Desktop & Start Menu shortcuts.
2. **Windows Portable Folder:** Download [**PrintLayout-Studio-Portable.zip**](https://github.com/Syed-Hamza13/PrintLayout-Studio/releases/latest/download/PrintLayout-Studio-Portable.zip), extract anywhere (PC or USB), and double-click `PrintLayout-Studio.exe`.

### Option B — Run from Source Code (Windows, macOS, Linux)

```bash
# 1. install dependencies for all three workspaces
npm install

# 2. development mode — Express API on :8787, Vite UI on :5173 with hot reload
npm run dev
```

Open **http://localhost:5173**.

For a single-process production run (the API also serves the built UI):

```bash
npm run build     # compiles shared, then the client bundle, then the server
npm start         # http://localhost:8787
```

Open **http://localhost:8787**.

### Windows Installer & Portable build (no Node.js required)

To package a self-contained portable folder and `.zip` that runs on any Windows 10/11 PC without installing
Node.js or npm:

```bash
npm run package:portable
```

This builds everything, bundles the server with `esbuild`, and creates:

- `dist/PrintLayout-Studio-Portable/` — copy to any PC or USB drive and double-click `PrintLayout-Studio.exe`:
  - Runs silently in the background with a system tray icon near the Windows clock (no black Command Prompt window) and opens your default browser automatically.
  - Right-click the tray icon anytime to reopen the browser tab, open your templates folder, or stop the server (`Stop & Exit PrintLayout Studio`).
  - Reuses `http://127.0.0.1:8787` if already running, or picks a free port automatically if `8787` is busy.
  - Keeps saved layout templates portable inside `data/templates.json`.
  - (`Start PrintLayout Studio.bat` stays included if you ever want a terminal window for live logs.)
- `dist/PrintLayout-Studio-Portable.zip` — ready-to-share archive (~37 MB).

To also compile the full Windows installer (`dist/PrintLayout-Studio-Setup.exe` with Desktop & Start Menu
shortcuts, per-user install, and uninstaller — requires [Inno Setup 6](https://jrsoftware.org/isinfo.php)
locally, or runs automatically in GitHub Actions on tag push):

```bash
npm run package:installer
```

`npm run dev` builds the shared engine first, then starts three watchers: `shared` (TypeScript watch),
`server` (`tsx watch`) and `client` (`vite`). Press <kbd>Ctrl</kbd>+<kbd>C</kbd> to stop it; on Windows the
launcher kills each child's whole process tree, because stopping the `npm.cmd` wrapper alone would leave
the Node server running and hold port 8787.

---

## First booklet, step by step

This is the whole workflow with the sample document, so you can confirm the app works before using your own files.

1. **Start the app** (`npm run dev`, then open http://localhost:5173).
2. **Drop a PDF** onto the upload box — try `samples/sample-a4-20-pages.pdf` (20 pages, A4 portrait).
   The file is sent to the local Express server and stored under `tmp/`; nothing is uploaded to the internet.
3. **Switch mode** in the *Layout* section: choose **Booklet (imposition)**.
   The preview immediately shows sheet 1 as a two-page spread with **page 20 on the left and page 1 on the right** — that is the booklet cover spread.
4. **Check the summary badges** above the preview: `5 sheet(s)`, `10 printed face(s)`, `2 × 1 grid`, `210.0 x 297.0 mm`.
5. **Turn on double-sided printing** in *Double-sided printing → Print on both sides of the sheet*, and pick the flip edge your printer driver shows (long edge is the usual portrait choice).
6. **Click through the sheets** with the toolbar arrows, or use **Front / Back** to see both faces of one sheet. Sheet 2's back is pages **4 | 17**.
7. **Add printing marks** if you want them: *Printing marks → Crop marks / Fold marks / Registration marks / Sheet identification*. They are drawn in the preview and in the exported PDF.
8. **Generate and download**: in the *Export* panel keep **Full PDF**, check the output file name (default
   `sample-a4-20-pages-booklet-imposed.pdf`), press **Generate print-ready PDF**, then **Download**.
9. **Print at 100 %** — turn off "fit to page" in the driver, otherwise the fold position moves. The
   *How to print this* panel lists the exact steps for the configuration you chose.

---

## Feature guide

### Paper and units

- **27 built-in presets** in 4 groups: ISO A (A0–A8, 9 sizes), ISO B (B0–B6, 7 sizes), North American
  (Letter, Legal, Tabloid, Ledger, Executive, Half Letter — 6 sizes) and printing SRA (SRA0–S4, 5 sizes),
  plus **Custom size…**. Choosing Custom seeds the width and height fields with the size you were using,
  so you can nudge one number instead of starting from scratch.
- **4 measurement units**: mm, cm, in, pt. Changing the unit converts every number you already typed
  (for example an 8 mm margin becomes 0.315 in) and the labels follow.
- **Sheet orientation** is the physical paper, not the page: portrait or landscape.

### N-up

- Quick **pages per sheet** buttons: 1, 2, 3, 4, 5, 6, 8, 9, 12, 16 — plus **Other** for any value from 1 to 100.
- **Auto grid** picks columns × rows that match the shape of your PDF pages; turn it off to set columns
  and rows yourself (1–20 each).
- **Reading order** — 5 options: left→right/top→bottom, right→left/top→bottom, top→bottom/left→right,
  bottom→top/left→right, and bottom→top/right→left (the mirror order for right-to-left books).
- **Keep blank cells on the last sheet** decides whether the final partial sheet is padded to a full grid.

### Booklet

- **Pages per side** — 2 (the classic 1-fold saddle-stitch spread), or 4, 8 and 16 for multi-spread sheets:
  - **4 pages per side (`2×2`, 8 pages/sheet)** defaults to **Fold (Quarto)**: the top row rotates 180° so folding the sheet in half horizontally and then vertically creates a sequential 8-page booklet (`1–8` on sheet 1, `9–16` on sheet 2, etc.) without cutting first.
  - **8 pages per side (`4×2`, 16 pages/sheet)** defaults to **Fold (Octavo)**: the top row rotates 180° for 3-fold 16-page signatures.
  - **Cut & nest** is selectable for 4 and 8 pages per side (and always used at 16 per side): spreads stay upright on a `2 × (pages ÷ 2)` grid, cut apart along the dashed section lines and nested outermost-first.
- **Signatures** of 4, 8, 12, 16, 24 or 32 positions, or **auto**: in folded quarto/octavo mode, auto keeps each physical sheet as its own sequential section (`8` or `16` pages); in 2-per-side or cut-and-nest mode, it picks the smallest standard size that holds the document (falling back to 16-page signatures for long documents, rounded to a multiple of the sheet capacity).
- **Left or right binding** — left is for Latin scripts, right mirrors the geometry for right-to-left books.
- **Creep compensation** in the current unit pushes inner sheets outward so the fold does not drift.
- **Leading / trailing blank** insert deliberate empty positions; useful for a title page or a blank back cover.
- **Print the empty final face** — off removes only trailing empty faces from the output and tells you how
  many it dropped. Earlier blanks stay, because removing them would shift pages onto the wrong side of a sheet.

### Copies per sheet (work and turn)

`Layout → Copies per sheet` tiles 1, 2 or 4 **identical** copies of the whole form on one physical sheet —
2×1 or 2×2 blocks separated by a dashed cut line. It applies to N-up and booklet alike.

The point is press efficiency: two copies of a 20-page document laid out 4-up normally needs 10 sheets, but
at 2 copies per sheet it needs 5, and you guillotine the pairs apart. The *How to print this* panel adds the
cut-apart step, and the preview draws the cut line so the blocks cannot be mistaken for different pages.

### Pages, scaling and rotation

- **Page selection**: all, odd, even, or a custom range such as `1-10, 15, 22-26`. The panel shows the
  resolved selection (`4 of 8 page(s) selected · 1-3, 7`) and the per-page rotation list follows it.
- **Scaling**: fit to cell, fill cell, original size, or a custom percentage (1–1000 %). Scaling is always
  proportional — pages are never stretched.
- **Rotation**: the app reads each page's own `/Rotate` flag, can turn a landscape page sideways to use
  more of a tall cell (the rotated page is outlined in amber in the preview), apply a fixed 0/90/180/270°
  rotation to everything, or rotate individual pages.

### Duplex

- **Print on both sides of the sheet** produces front and back faces.
- **Flip direction**: long edge (book style) or short edge (calendar style).
- **Back-side rotation**: auto (default), never, or always 180°. The panel tells you what "auto" decided
  and why, so a driver that prints backs upside down can be corrected in one click.
- **Manual duplex** ("My printer cannot turn paper over automatically") exports two files — fronts and
  backs — with re-insertion instructions, and an optional **reverse back order** for printers that return
  the stack face up.

### Printing marks

7 independent toggles (all disabled by default): crop marks, fold marks, registration marks, centre marks,
bleed guides, **Sheet number** (`Sheet 1 of 4 sig 1 of 4 (front)`), and **Page number** (`P1`, `P2`… under each
page). Mark size, offset, line thickness, bleed and colour are all adjustable. Marks are drawn outside the
page boxes where there is room and skipped where they would land on your content.

**Cut guides are the exception**: the dashed line between stacked booklet sections and between tiled copies
is printed whether or not any mark toggle is on, because without it the sheet cannot be trimmed apart. It
uses the mark colour and line thickness, and the preview draws it the same way.

### Templates & session persistence

- **Saved templates:** Configure your layout, sheet size, gutters, scaling, duplex, and marks once, then click
  **Save as template** at the top of the settings panel and enter a name (stored persistently in `data/templates.json`).
  Next time you upload a PDF, pick your template from **Templates** or the **Quick apply template** dropdown in Export
  and click **Generate print-ready PDF**.
- **Tab reload persistence:** Both your uploaded PDF and your active settings stay intact if you reload the browser
  page; they clear automatically when you close the tab or click **Remove** on the document card.

### Export

Four choices in the *What to generate* control:

| Choice | Result |
| --- | --- |
| **Full PDF** | One file, fronts and backs interleaved — ready for duplex printing. |
| **Fronts** | Only front faces. |
| **Backs** | Only back faces (needs double-sided printing switched on). |
| **Two files** | Two downloads: `<name>-fronts.pdf` and `<name>-backs.pdf`. |

**Backs** and **Two files** are disabled while the layout has no back faces, and the server refuses to
write an empty back file, so you cannot end up with a 0-page PDF.

Every export reports sheet count, printed-face count, paper size and file size, and the generated PDF
carries `PrintLayout Studio 0.1.0` as both Producer and Creator.

---

## How the booklet maths works

A signature of `N` positions (always a multiple of 4) folds from `N / 4` sheets. For sheet `s`
(0-based) of a left-bound signature:

```
front: [ N - 2s ] [ 2s + 1 ]
back : [ 2s + 2 ] [ N - 2s - 1 ]
```

An 8-page booklet therefore prints like this:

| Physical sheet | Front | Back |
| --- | --- | --- |
| 1 | 8 \| 1 | 2 \| 7 |
| 2 | 6 \| 3 | 4 \| 5 |

Fold both sheets and the reading order is 1 → 8. Right binding mirrors each row horizontally; creep
offset for position `pos` in a signature of `k` sheets is scaled by `min(pos, k - 1 - pos)`, so the
outermost sheet is unmoved and the innermost moves the most.

### Folded quarto (4 pages per side) and octavo (8 pages per side)

In **Fold** mode, the top row is rotated `180°` so folding horizontally first (top half behind bottom half)
turns the upper row upright, and subsequent vertical fold(s) place pages in `1 → N` reading order:

At **4 per side (Quarto, `2×2`)**, an 8-page signature prints on one sheet as:

| Physical sheet | Front (top row `180°`, bottom row `0°`) | Back (top row `180°`, bottom row `0°`) |
| --- | --- | --- |
| 1 | `5↓ \| 4↓` then `8↑ \| 1↑` | `3↓ \| 6↓` then `2↑ \| 7↑` |

With *auto* signature enabled, a 32-page document becomes 4 sequential 8-page sheets (`1–8`, `9–16`, `17–24`,
`25–32`); incomplete final sheets pad the remaining slots with blanks. At **8 per side (Octavo, `4×2`)**,
each 16-page sheet places `5↓ 12↓ 13↓ 4↓ / 8↑ 9↑ 16↑ 1↑` (front) and `3↓ 14↓ 11↓ 6↓ / 2↑ 15↑ 10↑ 7↑` (back)
for 3-fold binding.

### Cut & nest (stacked spreads)

With **Cut & nest** selected (or at 16 pages per side), `k = pages ÷ 2` consecutive virtual spreads share
one physical sheet, spread `i` occupying row `i` from the top, both faces upright. At 4 per side, an
8-page signature becomes:

| Physical sheet | Front (top row, then bottom row) | Back |
| --- | --- | --- |
| 1 | `8 \| 1` then `6 \| 3` | `2 \| 7` then `4 \| 5` |

Cut along the dashed section line, drop the `6\|3 / 4\|5` strip inside the `8\|1 / 2\|7` strip, fold and
staple once — the reading order is still 1 → 8. The signature length must divide by `2 × pages per side`,
which is why the app rounds an auto signature up (e.g. a 10-page document at 4 per side uses a 16-position
signature and adds 6 blanks).

This is real imposition, not sequential N-up: the exported page order is the tables above. The behaviour
is pinned by the tests in [shared/test/booklet.test.ts](shared/test/booklet.test.ts), including the
8-page and 32-page quarto folding tables, 16-page octavo, and cut-and-nest levels.

---

## Where everything is in the interface

- **Top bar** — app name, the loaded document name (`sample-a4-20-pages.pdf`),
  **Reset settings**, and an **info symbol (ⓘ)** on the right.
- **Left column** — the document card (name, page count, size, mixed page sizes, rotated-page notice,
  Replace / Remove), **Templates** (save, update, apply, delete presets), followed by 7 collapsible setting
  sections: Layout, Sheet size, Pages to print, Margins/gutters/alignment, Scaling and rotation, Double-sided
  printing, Printing marks.
- **Centre** — the live sheet preview: summary badges, **3D Fold & Flip Preview** button (in booklet mode —
  with step-by-step folding, `Slow / Normal / Fast` animation speed, and realistic 3D page flipping), sheet
  navigation (first/previous/number/next/last), Front/Back, signature indicator, zoom, guide toggles for
  margins/cells/page labels, a collapsible animated corner notices bell, and a horizontal strip of every sheet.
- **Right column** — Export: **Quick apply template**, scope, output file name, summary, **Preview Fold & Flip
  Book** (booklet mode), **Generate print-ready PDF**, the download cards, and *How to print this* with
  plain-language steps and folding notes.
- **The ⓘ info symbol opens the About page**, which shows the free & open-source overview, badges, what the app
  does, the author card linking to [github.com/Syed-Hamza13](https://github.com/Syed-Hamza13), **Idea & Special
  Thanks** (`Tariq Khan`), links to the repository, **Report an issue**, the source tree, and **Gmail contact**
  (`syed13hamza@gmail.com`). Press <kbd>Esc</kbd> or click the backdrop to close it.
- **Small screens** — below the `xl` breakpoint the columns stack into one, the settings move into a drawer
  opened by the ☰ button in the top bar, and the export panel sits under the preview.

---

## Configuration (environment variables)

All optional. Read in [server/src/config/env.ts](server/src/config/env.ts).

| Variable | Default | Meaning |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address. Loopback by default so the tool is not reachable from the network. |
| `PORT` | `8787` | API (and built UI) port. |
| `MAX_UPLOAD_MB` | `60` | Upload limit. Larger PDFs are rejected with a clear message. |
| `TMP_DIR` | `<repo>/tmp` | Where uploads and generated files are stored. |
| `DATA_DIR` | `<repo>/data` | Where persistent saved templates (`templates.json`) are stored. |
| `CLIENT_DIST` | `<repo>/client/dist` | Built frontend directory served by Express. |
| `CLIENT_PUBLIC` | `<repo>/client/public` | Public static assets (such as custom logos) served ahead of `CLIENT_DIST`. |
| `PRINTLAYOUT_ROOT` | `<repo>` | Base directory used to resolve default folders in portable builds. |
| `TMP_TTL_MINUTES` | `120` | Age after which the sweeper deletes abandoned uploads and exports. |

To expose the tool on a LAN (not recommended — there is no authentication): `HOST=0.0.0.0 npm start`.

---

## Project structure

An npm workspaces monorepo: 56 source files and about 6,000 lines of TypeScript/TSX, split so that no PDF
logic lives in a React component or an Express route handler.

```
shared/   the imposition engine — pure TypeScript, no I/O, used by BOTH sides
  src/units.ts, paper-sizes.ts, page-range.ts, grid.ts, sequence.ts, plan.ts,
      marks.ts, instructions.ts, book-preview.ts, types.ts, defaults.ts, meta.ts, index.ts
server/   Express + pdf-lib — storage, inspection, export, templates
  src/routes/        REST endpoints only
  src/controllers/   request/response shaping
  src/services/pdf/  upload storage, PDF inspection, cleanup
  src/services/export/  vector export from a plan
  src/services/templates/  JSON template persistence
  src/validators/    Zod schemas
client/   React + Vite + Tailwind — UI and canvas preview
  src/hooks/         config, document, plan, templates, thumbnails, hi-res pages
  src/services/      API client, PDF.js thumbnails, canvas sheet renderer
  src/components/    upload, document, settings, preview, export, about, layout, common
samples/  three test PDFs (see below)
scripts/dev.mjs             starts shared watch + server + Vite together
scripts/package-portable.mjs builds the standalone Windows portable folder + .zip
```

The important design rule: **the browser preview and the PDF export call the same `buildPlan()`**, so the
sheet you see is geometrically the sheet that gets written.

---

## HTTP API

JSON in, JSON out. Errors are always `{ "error": { "code": "...", "message": "..." } }` with plain-language
messages.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness, temp directory, whether the built UI exists. |
| `GET` | `/api/meta` | App name, version, host, upload limit. |
| `POST` | `/api/pdf/upload` | `multipart/form-data` with a `file` field. Returns page count and per-page size/rotation. |
| `GET` | `/api/pdf/:documentId/info` | Re-read a stored document's info. |
| `GET` | `/api/pdf/:documentId/file` | Stream the stored source PDF bytes (used to restore the active tab on reload). |
| `DELETE` | `/api/pdf/:documentId` | Remove an upload. |
| `POST` | `/api/pdf/preview` | Validate a layout and return the full imposition plan + print instructions. |
| `POST` | `/api/pdf/export` | Build the imposed PDF; returns `jobId`, `downloadUrl`, counts and warnings. |
| `GET` | `/api/pdf/download/:jobId` | Stream the generated PDF as an attachment. |
| `POST` | `/api/imposition/nup` · `/api/imposition/booklet` | The plan for one mode, for scripting or checks. |
| `GET` | `/api/templates` | List saved layout templates from `templates.json`. |
| `POST` | `/api/templates` | Save a named layout template (`name`, `config`). |
| `PUT` | `/api/templates/:templateId` | Update/overwrite a saved template. |
| `DELETE` | `/api/templates/:templateId` | Delete a saved template. |

Security posture: files are validated by their `%PDF-` header rather than the extension, document and job
identifiers are opaque IDs (never filesystem paths), uploads are capped, the server binds to loopback, and
temporary files are swept on start and periodically.

---

## Development commands

From the repository root:

| Command | Does |
| --- | --- |
| `npm run dev` | Build shared, then run shared watch + API + Vite. |
| `npm run build` | Compile shared → build the client bundle → compile the server. |
| `npm run package:portable` | Build everything and bundle `dist/PrintLayout-Studio-Portable/` + `.zip` for Windows. |
| `npm run package:installer` | Compile `dist/PrintLayout-Studio-Setup.exe` via Inno Setup 6 (Desktop & Start Menu shortcuts). |
| `npm start` | Run `server/dist/server.js`, which also serves `client/dist`. |
| `npm test` | Run the Vitest suite once. |
| `npm run test:watch` | Watch mode. |
| `npm run typecheck` | `tsc --noEmit` for all three workspaces. |
| `npm run lint` | ESLint (flat config, typescript-eslint). |
| `npm run format` | Prettier over TS/TSX/JS/MJS/JSON/MD/CSS. |

---

## Tests

`npm test` runs **99 tests in 4 files** and takes about two seconds:

| File | Tests | Covers |
| --- | --- | --- |
| [shared/test/core.test.ts](shared/test/core.test.ts) | 21 | units, paper sizes, page-range parsing, defaults, sheet/page number marks geometry |
| [shared/test/booklet.test.ts](shared/test/booklet.test.ts) | 35 | signature maths, 8-page and 32-page quarto folding, 16-page octavo, cut-and-nest, binding, creep, blanks, copies per sheet, cut guides, folded book preview leaves |
| [shared/test/nup.test.ts](shared/test/nup.test.ts) | 24 | grids, all five reading orders, spacing, alignment, scaling, page selection |
| [server/test/export.test.ts](server/test/export.test.ts) | 19 | real PDFs written with pdf-lib: page count, geometry, rotation, metadata, folded quarto & nested booklets, duplicate forms, file naming, JSON template store persistence |

The export tests build source PDFs on the fly, run the exporter, then reload the output and measure the
resulting page boxes — so the tests prove the file, not just the plan.

---

## Sample PDFs

Three generated documents in `samples/` let you try every path without hunting for a file:

| File | Pages | Page box | Notes |
| --- | --- | --- | --- |
| `sample-a4-20-pages.pdf` | 20 | 595 × 842 pt (A4 portrait) | Good for 2-up/4-up and a 5-sheet booklet. |
| `sample-a4-landscape-12-pages.pdf` | 12 | 842 × 595 pt (A4 landscape) | Exercises sideways pages and auto-rotate. |
| `sample-a5-rotated-8-pages.pdf` | 8 | 420 × 595 pt (A5) | Page 3 carries `/Rotate 90` and page 6 `/Rotate 180`, so you can watch the orientation detection and the amber rotated-page outline. |

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `EADDRINUSE 127.0.0.1:8787` when starting | Another copy is already running. Close it, or start with `PORT=8788 npm start`. |
| `npm run dev` exits instantly with `spawn EINVAL` | An old copy of `scripts/dev.mjs` that spawns `npm.cmd` without a shell — Node blocks that for security. Pull the current launcher; it uses a shell on Windows and kills the whole process tree on exit. |
| Upload rejected: "That file is not a PDF" | The bytes do not start with `%PDF-`. Some scanners save a `.pdf` name over another format — re-export the file. |
| Upload rejected for size | Raise the cap: `MAX_UPLOAD_MB=200 npm start`. |
| Preview shows grey crossed-out cells | The PDF.js thumbnails for those pages are still rendering (large documents) or failed. The export is unaffected — it is vector, not raster. |
| Backs print upside down | *Double-sided printing → Back-side rotation* → choose the other value, or switch the flip edge. |
| Booklet backs come out in reverse order | Manual duplex only: turn on **Reverse the order of the back-side sheets** and generate again. |
| Fold lands in the wrong place after printing | The driver scaled the page. Print at 100 % / actual size and disable "shrink oversized pages". |
| "That uploaded document is no longer on the server" | The temp sweeper removed it after `TMP_TTL_MINUTES`. Upload the PDF again. |
| Blank preview area on a narrow window | The stage needs height; scroll so the sheet area is visible, or widen the window. |

---

## Known limitations

Stated honestly so you are not surprised:

- **No authentication and no multi-user support.** It is a personal tool bound to loopback by design.
- **Cropping is only applied at 0° and 180° page rotation.** A rotated crop rectangle cannot be rebuilt
  reliably, so the exporter drops the crop, fits the whole page instead, and adds an info warning naming
  the page.
- **`fill` scaling falls back to `fit`** when the page cannot be cropped, rather than silently cutting content.
- **PDF.js previews are rasterised in HD (up to 1600 px on the long edge upfront for PDFs up to 36 pages, or fast 680 px base + 1600 px on-demand for larger PDFs)** with progressive Canvas mipmaps purely for the preview; the export
  never rasterises, so the output preserves 100% vector quality.
- **Encrypted PDFs are rejected** with a plain-language message rather than attempted.
- **Vector text is preserved but fonts are not embedded by this tool** — they are copied with the page.
  A PDF that relies on non-embedded fonts may render differently on the printer.
- **Form fields, annotations and layers are not re-imposed**; the page's appearance stream is what is placed.
- **Booklet output assumes one signature per fold group.** Very long documents are split into multiple
  signatures that you staple and bind together; the app tells you how many.

---

## Glossary

- **Imposition** — arranging pages on a sheet so the finished, folded product reads correctly.
- **N-up** — placing N pages on one sheet (2-up, 4-up, 8-up…).
- **Signature** — a group of sheets that are printed, folded and stapled as one unit. Its page count must
  be a multiple of 4.
- **Spread** — the two pages that sit side by side on one face of a folded sheet.
- **Duplex / long edge / short edge** — printing on both sides; the edge the paper is turned on, matching
  the wording in your printer driver.
- **Creep** — the outward shift of inner pages in a folded booklet, compensated here in millimetres (or
  your chosen unit).
- **Crop marks** — ticks showing where to trim. **Fold marks** — ticks at the centre fold.
  **Registration marks** — target circles used to align colour plates.
- **Bleed** — how far content is allowed to run past the trim line.
- **Gutter** — extra space between pages, or down the fold (inner gutter) / at the sheet edges (outer gutter).
- **MediaBox / CropBox / `/Rotate`** — the PDF page's raw size, its visible box, and the rotation a viewer
  applies to it. This app folds `/Rotate` into the effective page size before laying anything out.

---

## Contributing

Issues and pull requests are welcome at
[github.com/Syed-Hamza13/PrintLayout-Studio](https://github.com/Syed-Hamza13/PrintLayout-Studio).

```bash
git clone https://github.com/Syed-Hamza13/PrintLayout-Studio.git
cd PrintLayout-Studio
npm install
npm run dev
```

Before opening a pull request:

```bash
npm run typecheck && npm run lint && npm test
```

If you change the imposition maths, add a test — the booklet and N-up tables are the parts that must stay
provably correct. Please keep PDF logic out of React components and route handlers; `shared/` is the only
place layout is calculated.

---

## Author and license

**Syed Hamza** — [@Syed-Hamza13](https://github.com/Syed-Hamza13) · <syed13hamza@gmail.com>

**Idea & Special Thanks:** **Tariq Khan** (<tariq_romy@yahoo.com>) — for inspiring the concept, sharing print-shop imposition requirements, and guiding the folding workflow.

Released as **free and open source software** under the **MIT License** — see [LICENSE](LICENSE).
You are free to use, copy, modify, merge, publish, distribute, sublicense and sell copies of this
software, with attribution retained as required by the licence.

> PrintLayout Studio © 2026 Syed Hamza · MIT (open source) · Files never leave your machine.
