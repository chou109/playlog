# Playlog 游迹册

A personal timeline for game spending. Playlog keeps games, consoles, peripherals and subscriptions in one visual archive, with prices, play status, covers, galleries and descriptions attached to every entry.

[简体中文](README.md) | English

![Playlog timeline](https://img.shields.io/badge/Playlog-timeline-d7fa80?style=flat-square&labelColor=0f1515)
![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=0f1515)
![Express](https://img.shields.io/badge/Express-API-ffffff?style=flat-square&labelColor=0f1515)
![SQLite](https://img.shields.io/badge/SQLite-persistent-003b57?style=flat-square&labelColor=0f1515)

## Overview

Playlog is a maintainable personal library for purchases and playthroughs. The frontend uses React and Vite. The backend uses Node.js, Express and SQLite. User actions are persisted through an API rather than a static in-memory list, so create, read, update, delete and play-status changes survive page refreshes.

Each account has a private library, photos, categories, preferences and totals. The administrator can disable and reactivate members. Git ignores both runtime directories, `server/data` and `server/uploads`.

## Capabilities

| Area | What it provides |
| --- | --- |
| Timeline | Select a month or its arrow to hide or show its entries. **Collapse all** keeps each month and its total together on alternating sides of the timeline |
| Quick navigation | Each tick on the right represents a month. Hover to preview the month, total and entry titles, then click to jump. On touchscreens, slide along the ticks to preview and release to jump |
| Pricing | Live totals from item prices, with notes for free claims, family libraries, XGP and resale recovery |
| Categories | Games, consoles, peripherals and subscriptions, with custom types available in the editor |
| Covers | Upload, search, import or remove portrait and landscape covers independently. With one image, you can choose to use it in both layouts |
| Play status | Unplayed game covers appear dimmer on the timeline. Only games have a play status. Selecting another category clears and hides the play-status filter |
| Details | Select a cover or title to see its category, date, description, gallery, source and price. Mark games as played in the details dialog and preview local uploads in the editor |
| CRUD | Create, read, update and delete through a REST API |
| Filters | Search by title, source or description, plus category and play-status filters |
| Theme shop | Open the shop in the top bar and select one of eight themes to apply and save it immediately. Choose **Compare** for side-by-side desktop and phone previews |
| Preferences | Landscape is the default. Devices signed in to the same account share the theme, layout, language, category, play-status filter, collapsed months and theme comparison layout. Search terms reset on reload |
| Localization | Simplified Chinese and English with localized dates and number formatting |
| Persistence | SQLite for records and local file storage for uploaded images |

## Quick start

### Requirements

- Node.js 22.22 or newer
- npm 10 or newer

### Install and run

```bash
git clone https://github.com/chou109/playlog.git
cd playlog
npm install
npm run setup
npm run dev
```

Open `http://localhost:5173`. Development mode starts the Vite frontend and the Playlog API on `http://localhost:3001`.

### Production build

```bash
npm run build
npm start
```

After the build, Express serves the frontend from `dist` and continues to expose the API and uploaded images.

## Owner setup and upgrades

1. **Before upgrading**, stop the old service and back up all of `server/data` and `server/uploads`. Keep the original project directory and service account. For a new installation, follow Quick start above.
2. Run `npm run setup` in the project directory as the service user. Open the home page, enter the one-time code from the terminal within 15 minutes and choose an admin username and password. Rerun the command if the code expires. Keep the code private. Setup is required only once.
3. The admin retains the original `server/data/playlog.db` and images in place. The first multi-user startup makes a database snapshot at `server/data/before-accounts.db`. It excludes images, so keep the full backup. Registration opens after setup.
4. Open your avatar to sign out or manage members. Disabling revokes sessions and retains data. Each member has separate `server/data/<id>/playlog.db` and `server/uploads/<id>/` paths. Accounts and sessions live in `server/data/accounts.db`. The admin interface cannot browse member libraries.

The server listens on `127.0.0.1:3001` by default. Set `X-Forwarded-Proto` on your HTTPS reverse proxy and forward both `/uploads/` and `/api/` to the application. Never expose runtime directories as static files. To store `data/` and `uploads/` under a custom path, set `PLAYLOG_HOME` for both the server and the setup command.

## API

Requests use a session cookie. Send `X-Playlog` with the current user ID for writes and `guest` for setup, sign-in and registration.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/session` | Current user and setup status |
| `POST` | `/api/auth/{setup,register,login,logout}` | Setup, registration, sign-in and sign-out |
| `GET` / `PATCH` | `/api/users` / `/api/users/:id` | Admin only. List or toggle members |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/items` | List records with `search`, `category` and `played` query parameters |
| `GET` | `/api/items/:id` | Read one record |
| `POST` | `/api/items` | Create a record with `portraitCover`, `landscapeCover` and up to 12 `gallery` files |
| `PUT` | `/api/items/:id` | Update a record, append gallery files or replace or remove either cover |
| `DELETE` | `/api/items/:id` | Delete a record and its uploaded files |
| `GET` | `/api/summary` | Return total spending, record count, game count, backlog count and backlog spending (`unplayedTotal`) |
| `GET` | `/api/categories` | List the four built-in types and custom types |
| `POST` | `/api/categories` | Create a custom type |
| `GET` | `/api/preferences` | Read the library’s display preferences |
| `PATCH` | `/api/preferences` | Submit changed fields as JSON. Add `?initialize=true` to fill only missing fields |
| `GET` | `/api/cover-search` | Pass `query`, `category` and `orientation` (`portrait` or `landscape`). Games accept an optional `platform` and a `preferredTitle` for ranking only. Other categories combine multiple image sources |
| `GET` / `POST` / `DELETE` | `/api/cover-batch` | Check, start or stop a task · `orientation` = `landscape` / `portrait` / `both`, `includeShared` = `false` |
| `POST` | `/api/cover-import` | Download a remote image into `server/uploads` |

Create and update requests use `multipart/form-data`. Regular fields are `date`, `title`, `category`, `price`, `played`, `source` and `description`.

### Fill missing covers

Select **Fill covers** in the top bar, choose landscape, portrait or both, review the count and start. This includes every category in your account, even records hidden by filters. Slots sharing another image are skipped unless you opt in. Existing files are kept.

Each empty slot gets the first matching image from the record editor’s search. When console galleries return only a series, a partial title or an older platform, the task flags the slot for manual selection. Record titles are sent to the relevant image providers. If the original is unavailable, Playlog tries only that image’s preview. Check the task summary for missing results and failed downloads.

Closing the dialog or refreshing the page leaves the task running. Stopping keeps saved images. If the server restarts, run the task again to fill the remaining slots.

### Portrait and landscape covers

Choose **Search online** in either cover slot. Switch between portrait and landscape in the results without retyping the title. Selecting an image downloads it to `server/uploads`. Save the record to apply your choice. Searching alone leaves the record unchanged.

When you have one image, a checkbox lets you use it in both layouts. New covers default to the chosen slot, with a theme placeholder in the other. On upgrade, Playlog assigns existing images by their dimensions and enables sharing to preserve both views. When both slots are filled, each layout uses its own image.

The API accepts local image paths in `portraitCoverPath` and `landscapeCoverPath`. Omit a field to keep its image or send an empty string to remove it. Use `shareCover` to enable or disable sharing.

With **Auto** selected, a search for “路易吉鬼屋3” looks up “Luigi’s Mansion 3” on Nintendo and in the [LaunchBox community gallery](https://gamesdb.launchbox-app.com/games/images/121964-luigis-mansion-3). Choose from box art, posters, banners and backgrounds. Results show the provider and region when available.

The platform selector supports `auto`, `switch`, `playstation`, `xbox`, `steam` and `launchbox`. The editor can infer a platform from the source tag, such as “卡带” for Switch. Source notes stay local. If the platform is unknown, Playlog checks Steam first and tries LaunchBox and Nintendo when there is no exact match.

Switch searches cover both Switch and Switch 2. Try “Ocarina of Time”, “OOT” or “塞尔达传说 时之笛” for the same game. A series search such as “Zelda” prioritizes the game you’re editing, then shows other titles. Check the platform, region and artwork type before choosing. Editing the query leaves the record title unchanged.

Playlog recognizes common aliases, abbreviations and edition suffixes. For unfamiliar Chinese titles, it tries to find the English game title through [Wikidata](https://www.wikidata.org/wiki/Help:Data_access). Console galleries also support partial titles and subtitles.

Nintendo and LaunchBox work without API keys. Set `STEAMGRIDDB_API_KEY` to include SteamGridDB in automatic and console searches. Server-side searches and image imports respect `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY`. Restart the server after changing these variables.

### Images for consoles, peripherals and subscriptions

Try “Switch 2”, “Switch OLED”, “Switch Pro Controller” or “XGP” in the matching category. Playlog searches Wikimedia Commons, Openverse and Bing Images. It also checks Nintendo’s product catalog for landscape Switch images and the Microsoft Store for Game Pass artwork. Each search returns up to eight distinct images.

If one source times out or rate-limits requests, the others can still return results. After HTTP 429, Playlog pauses requests to that source for the `Retry-After` interval, or 60 seconds by default. If the original download fails, Playlog tries the same image’s preview when available and warns you about the lower resolution.

### Preferences across devices

Sign in to the same account on another device to load your settings. Refresh an existing tab to pick up changes. On the admin’s first visit to the home page after an upgrade, your old browser settings fill in missing fields only. Independent installations with separate SQLite databases do not sync automatically.

## Data model

Free claims, family-library access and XGP titles in the original list have a price of `0` and a source label. Monthly subtotals and totals are calculated from individual records.

Upgrades retain the existing database. New accounts start empty. Restarting an empty library never repopulates it. Only games include a `played` field in API responses or appear in results filtered by play status.

**Backlog** shows the share of games you have yet to play. **Backlog spending** shows how much you spent on those games and their share of total spending across all categories, including consoles, peripherals and subscriptions. Free games count toward the backlog without adding to spending. Each percentage reads 0% when its denominator is zero.

Search and filters update the month list and subtotals. Total spent always covers the entire library. Jumping to a month preserves its expanded or collapsed state. The timeline keeps your place when you save an entry, replace a cover or change a game’s play status.

## Project structure

```text
playlog/
├─ server/
│  ├─ index.js          # Express entry, snapshots and account routing
│  ├─ accounts.js       # Login, sessions and member management
│  ├─ library.js        # Per-user SQLite and private uploads
│  ├─ records.js        # Record conversion, filters and summary calculations
│  ├─ coverBatch.js     # Per-account cover queue
│  ├─ coverFiles.js     # Cover storage and migration
│  ├─ gameCovers.js     # Steam search and artwork deduplication
│  ├─ consoleCovers.js  # Console matching, community galleries and combined results
│  ├─ productCovers.js  # Non-game image search, deduplication and rate limits
│  ├─ preferences.js    # SQLite preference validation and partial updates
│  ├─ gameAliases.js    # Original titles, Chinese names and abbreviations
│  ├─ data/             # Runtime SQLite database
│  └─ uploads/          # Runtime image files
├─ src/
│  ├─ data/seed.ts      # Legacy sample list and record types
│  ├─ api.ts            # Frontend API client
│  ├─ App.tsx           # Timeline, filters, details and editor
│  ├─ timelinePosition.ts # Keep the visible row in place during updates
│  ├─ RecordDialog.tsx  # Record dialogs and local image previews
│  ├─ CoverBatch.tsx    # Batch options, progress and results
│  ├─ CoverEditor.tsx   # Cover uploads, search and sharing
│  ├─ Scenery.tsx       # Scene marks, weather and particles
│  ├─ ThemeShop.tsx     # Theme selection
│  ├─ GameOverview.tsx  # Five distinct layouts and spending summaries
│  ├─ World.tsx         # Full-screen timeline scenery
│  ├─ usePreferences.ts # Migrate browser settings and save changes
│  ├─ assets/           # Original artwork and animated scenes
│  ├─ themes.css        # Theme shop and first three themes
│  ├─ scenes.css        # Styles for five additional games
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
npm test          # Test records, totals, cover search and import, scroll position and preferences
npm start         # Start the built application
```

## Design direction

| Persona 5 · Crimson Masquerade (default) | Persona 3 · Midnight Blue | Persona 4 · Golden Channel |
| :---: | :---: | :---: |
| ![Red and black mask](src/assets/crimson.svg) | ![A music player and earbuds in moonlit water](src/assets/midnight.svg) | ![Retro television and color bars](src/assets/golden.svg) |
| A train crosses a red and black skyline. Cutout letters land in sequence and clicks leave a star stamp | Earbuds and a music player drift under a moonlit clock. Clicks send ripples through the water | Spending appears on a retro TV while a tower broadcasts waves of color across a small town |

| Scene | Game reference | Art and motion |
| --- | --- | --- |
| ![Black Myth: Wukong](src/assets/scenes/wukong.webp) | [Black Myth: Wukong](https://www.playstation.com/en-us/games/black-myth-wukong/) | A vertical title, a scroll and prayer beads. A brass bell swings over mountain mist and a turning wheel. |
| ![Phantom Blade Zero](src/assets/scenes/blade.webp) | [Phantom Blade Zero](https://pbz.s-game.com/en-US/) | A mission report with segmented gauges and a side drawer. A lantern swings in driving rain. |
| ![Red Dead Redemption 2](src/assets/scenes/frontier.webp) | [Red Dead Redemption 2](https://store.rockstargames.com/game/buy-red-dead-redemption-2) | A western masthead, pinned receipt and photographs. Birds cross the canyon and tumbleweed rolls through the dust. |
| ![Clair Obscur: Expedition 33](src/assets/scenes/expedition.webp) | [Clair Obscur: Expedition 33](https://www.expedition33.com/) | A journal sidebar tracks the backlog on a brass dial. Petals drift over Lumière as the sky chart turns and the water shimmers. |
| ![The Legend of Zelda: Breath of the Wild](src/assets/scenes/wild.webp) | [The Legend of Zelda: Breath of the Wild](https://www.nintendo.com/us/store/products/the-legend-of-zelda-breath-of-the-wild-switch/) | Hearts track the played share above a field map with a wallet and a compass. Wind bows the grasses and blue flowers. |

Open **Theme shop** and select **Compare** to see your collection in desktop and mobile layouts. A preview leaves your active theme unchanged. Narrow screens use compact summaries. The background continues moving as you scroll through older records. Enable reduced motion in your operating system to stop looping animation, pointer parallax and click effects.

The themes use original artwork, SVG, CSS and Canvas. Game links point to visual references. No game files or music are bundled. See [fonts](src/assets/fonts) for the headline fonts and their licenses.

## Roadmap

- JSON import and export
- More detailed price types, including list price, sale price, recovery amount and subscription period
- Annual summaries and category trend charts

## License

No additional open-source license is attached at this stage. Add a license and content-source notes before deploying, sharing or redistributing the project.
