# Playlog 游迹册

A personal timeline for game spending. Playlog keeps games, consoles, peripherals and subscriptions in one visual archive, with prices, play status, covers, galleries and descriptions attached to every entry.

[简体中文](README.md) | English

![Playlog timeline](https://img.shields.io/badge/Playlog-timeline-d7fa80?style=flat-square&labelColor=0f1515)
![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=0f1515)
![Express](https://img.shields.io/badge/Express-API-ffffff?style=flat-square&labelColor=0f1515)
![SQLite](https://img.shields.io/badge/SQLite-persistent-003b57?style=flat-square&labelColor=0f1515)

## Overview

Playlog is a maintainable personal library for purchases and playthroughs. The frontend uses React and Vite. The backend uses Node.js, Express and SQLite. User actions are persisted through an API rather than a static in-memory list, so create, read, update, delete and play-status changes survive page refreshes.

The default deployment is a local single-user setup without accounts. Images are stored under `server/uploads` and records are stored in `server/data/playlog.db`. Both runtime directories are ignored by Git.

## Capabilities

| Area | What it provides |
| --- | --- |
| Timeline | Select a month or its arrow to hide or show its entries. **Collapse all** keeps each month and its total together on alternating sides of the timeline |
| Quick navigation | Each tick on the right represents a month. Hover to preview the month, total and entry titles, then click to jump. On touchscreens, slide along the ticks to preview and release to jump |
| Pricing | Live totals from item prices, with notes for free claims, family libraries, XGP and resale recovery |
| Categories | Games, consoles, peripherals and subscriptions, with custom types available in the editor |
| Covers | Portrait or landscape display, Steam search for games, Openverse search for other types, plus URL import and local upload |
| Play status | Unplayed game covers appear dimmer on the timeline. Only games have a play status. Selecting another category clears and hides the play-status filter |
| Details | Select a cover or title to see its category, date, description, gallery, source and price. Mark games as played in the details dialog and preview local uploads in the editor |
| CRUD | Create, read, update and delete through a REST API |
| Filters | Search by title, source or description, plus category and play-status filters |
| Theme shop | Open **Theme shop → Compare** to see desktop or phone layouts side by side. Select a theme to try it, then choose **Apply theme** to save it in this browser |
| Localization | Simplified Chinese and English with localized dates and number formatting |
| Persistence | SQLite for records and local file storage for uploaded images |

## Quick start

### Requirements

- Node.js 20 or newer
- npm 10 or newer

### Install and run

```bash
git clone https://github.com/chou109/playlog.git
cd playlog
npm install
npm run dev
```

Open `http://localhost:5173`. Development mode starts the Vite frontend and the Playlog API on `http://localhost:3001`.

### Production build

```bash
npm run build
npm start
```

After the build, Express serves the frontend from `dist` and continues to expose the API and uploaded images.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/items` | List records with `search`, `category` and `played` query parameters |
| `GET` | `/api/items/:id` | Read one record |
| `POST` | `/api/items` | Create a record with optional `cover` and multiple `gallery` files |
| `PUT` | `/api/items/:id` | Update a record, append gallery files or replace the cover |
| `DELETE` | `/api/items/:id` | Delete a record and its uploaded files |
| `GET` | `/api/summary` | Return total spending, record count, game count and backlog count |
| `GET` | `/api/categories` | List the four built-in types and custom types |
| `POST` | `/api/categories` | Create a custom type |
| `GET` | `/api/cover-search` | Search covers by name through Steam or Openverse |
| `POST` | `/api/cover-import` | Download a remote image into `server/uploads` |

Create and update requests use `multipart/form-data`. Regular fields are `date`, `title`, `category`, `price`, `played`, `source` and `description`.

Game cover search uses the Steam Store API by default. If `STEAMGRIDDB_API_KEY` is configured, SteamGridDB is preferred. Search results can be imported into local storage so records do not depend on remote hotlinks.

## Data model

The repository is seeded with the supplied game list plus separate entries for Xbox Game Pass, Nintendo Switch OLED and Nintendo Switch 2. Free claims, family-library access and XGP titles are stored with a price of `0` and a source label. Monthly totals are never read from a manually typed summary. They are recalculated from the item rows.

The initial library contains 137 entries, including 134 games, two consoles and one subscription. The backlog percentage is the share of games you have yet to play. It reads 0% if you have no games. Only games include a `played` field in API responses or appear in results filtered by play status.

Search and filters update the month list and subtotals. Total spent always covers the entire library. Jumping to a month preserves its expanded or collapsed state.

## Project structure

```text
playlog/
├─ server/
│  ├─ index.js          # Express API, SQLite setup and uploads
│  ├─ records.js        # Record conversion, filters and summary calculations
│  ├─ data/             # Runtime SQLite database
│  └─ uploads/          # Runtime image files
├─ src/
│  ├─ data/seed.ts      # Initial library seed
│  ├─ api.ts            # Frontend API client
│  ├─ App.tsx           # Timeline, filters, details and editor
│  ├─ RecordDialog.tsx  # Record dialogs and local image previews
│  ├─ ThemeShop.tsx     # Preview and apply themes
│  ├─ assets/           # Original artwork and animated scenes
│  ├─ themes.css        # Theme layouts
│  ├─ panels.css        # Form fields, dropdowns and dialogs
│  ├─ motion.css        # Backgrounds, timeline and interaction effects
│  └─ App.css           # Visual system and responsive layout
├─ public/themes.html   # Live desktop and phone comparisons
├─ README.md
├─ README.en.md
└─ vite.config.ts
```

## Development commands

```bash
npm run dev       # Start frontend and API together
npm run server    # Start the API only
npm run build     # Type-check and build the frontend
npm run lint      # Run oxlint
npm test          # Check play status, filters and totals
npm start         # Start the built application
```

## Design direction

| Persona 5 · Crimson Masquerade (default) | Persona 3 · Midnight Blue | Persona 4 · Golden Channel |
| :---: | :---: | :---: |
| ![Red and black mask](src/assets/crimson.svg) | ![A music player and earbuds in moonlit water](src/assets/midnight.svg) | ![Retro television and color bars](src/assets/golden.svg) |
| A train crosses a red and black skyline. Cutout letters land in sequence and clicks leave a star stamp | Earbuds and a music player drift under a moonlit clock. Clicks send ripples through the water | Spending appears on a retro TV while a tower broadcasts waves of color across a small town |

All three themes use original SVG illustrations and CSS graphics. On wide screens, each summary card shows a large figure below its label. Compact cards keep all three figures visible on smaller screens and leave more room for the timeline. Enable reduced motion in your operating system to stop looping backgrounds, pointer parallax and click effects.

## Roadmap

- JSON import and export
- Accounts and cross-device synchronization
- More detailed price types, including list price, sale price, recovery amount and subscription period
- Annual summaries and category trend charts

## License

No additional open-source license is attached at this stage. Add a license and content-source notes before deploying, sharing or redistributing the project.
