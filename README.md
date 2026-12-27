<div align="center">

# RESILIO CITY

**Urban Resilience Simulator & Geospatial Digital Twin for Indian Cities**

Explore municipal road networks, stress-test corridors against multi-hazard disasters, inspect live road condition over satellite imagery, and generate prioritized repair budgets with executive PDF reports.

[![Live Demo](https://img.shields.io/badge/Live_Website-resilio--city--1.onrender.com-dc6b38?style=for-the-badge)](https://resilio-city-1.onrender.com)

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Express_5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0f172a)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![deck.gl](https://img.shields.io/badge/deck.gl-9.3-dc6b38)](https://deck.gl/)
[![Three.js](https://img.shields.io/badge/Three.js-0.185-141110)](https://threejs.org/)

**[Launch Live Website →](https://resilio-city-1.onrender.com)** · [Quick Start](#-quick-start) · [Core Capabilities](#-core-capabilities) · [Architecture](#-architecture) · [API Reference](#-api-reference) · [Documentation](#-documentation--results)

</div>

---

## Overview

**Resilio City** (`v4.0.0`) is a full-stack geospatial digital twin built for exploring infrastructure vulnerability across Indian municipalities. Rather than relying on generic placeholder maps or flat fixed-cost estimates, the platform pairs municipal road graphs with physics-based hazard screening, 3D cross-sectional inspection, live condition overlays, satellite imagery, and transparent budget allocation.

- **51 cities** in the static registry (**55 ready municipal display networks** on local snapshot installations)
- **Obsidian + Warm Stone + Burnt Copper-Orange** editorial UI designed for map legibility and high contrast
- **Zero-secret local boot** via `Start-Resilio.cmd` or `node --expose-gc start-local.mjs`
- **Unified sign-in** for standard users and administrators (bcrypt-hashed credentials + JWT sessions)

---

## Core Capabilities

| Domain | What It Does |
| :--- | :--- |
| **City Atlas & Explorer** | Searchable directory of Indian municipalities with road-segment counts, state filtering, bookmarking, and instant SVG network previews. |
| **Interactive 3D Vector Map** | `deck.gl`-powered map showing municipal road networks colored by Road Condition Index (RCI), failure risk, closures, and hazard exposure. |
| **Multi-Hazard Stress Testing** | Simulate **Flood, Earthquake, Cyclone, Landslide, Heatwave, and Wildfire** scenarios with adjustable thresholds, terrain screening, and cascading impact views. |
| **Road Inspector (5 Tabs)** | Click any road to inspect: **3D Road** (interactive pavement cross-section & dotted route elevation), **Condition** (live verified survey feed + baseline/scenario delta), **Satellite** (Esri World Imagery colored by live condition or hazard exposure with survey pothole pin), **Nearby Services**, and **Names & Routes**. |
| **Official & Live Road Names** | Prioritizes official dataset tags (`official_name`, `nat_name`, `NH`/`SH`/`MDR` highway refs), resolves unnamed streets automatically via keyless **OSM Nominatim**, and supports optional live **Google Maps Geocoding REST API** when `GOOGLE_MAPS_API_KEY` is set. |
| **Risk + Severity + Traffic Budgets** | Prioritizes repair candidates by **closures first**, then composite score (**40% damage severity · 35% hazard risk · 25% traffic / road-class proxy**). Shows recommended budgets for **25%, 50%, 75%, and 100% (Repair Everything)** with a continuous 0–100% slider. |
| **Executive PDF Export** | Client-side Web Worker (`pdfmake`) generates paginated A4 **Road Repair Budget Plans** featuring KPI cards, coverage comparison tables, priority breakdowns, and a ranked road schedule. |
| **Satellite Road Coverage & Vision** | Scans municipal areas against OpenStreetMap for missing public streets and supports local **SegFormer** satellite road detection (`GeoTIFF` / `PNG` / `JPEG` / `WebP`). |
| **Emergency Dispatch Routing** | Resilient routing comparing baseline vs. disrupted accessibility to critical facilities across the saved road graph. |
| **Admin & City Petitions** | Unified authentication, city petition submission & review queue, provisioning logs, and live all-hazard monitoring dashboard. |

---

## Architecture

```text
resilio-city/
├── backend-ts/                       # Express 5 + TypeScript API server
│   ├── server.ts                     # REST routes, static serving, monitoring scheduler
│   ├── engine/
│   │   ├── auth_petition_engine.ts   # Unified user/admin bcrypt auth, JWT, petitions
│   │   ├── road_names.ts             # Official/Nominatim + optional Google Geocoding proxy
│   │   ├── road_vision.ts            # Local SegFormer satellite segmentation worker
│   │   ├── surveys.ts                # Provenance-verified live field survey feed
│   │   ├── terrain_screen.ts         # Multi-hazard terrain exposure screening
│   │   ├── municipal_geometry.ts     # Boundary clipping & geometry utilities
│   │   ├── municipal_graph.ts        # Road graph loading & connectivity
│   │   ├── cascade_engine.ts         # Cascading failure simulation
│   │   ├── emergency_intelligence.ts # Resilient emergency facility routing
│   │   └── models/                   # Treatment rates (DSR/MoRTH) & budget engine
│   └── scripts/                      # Data prep, migrations, and road_vision.py
│
├── frontend/                         # React 19 + TypeScript + Vite 8 client
│   ├── public/                       # Fonts, aerial assets, precomputed street prints
│   └── src/
│       ├── App.tsx                   # Client routing & session restoration
│       ├── pages/                    # EntryPage, Landing, MapView, AuthPage, PetitionPage, AdminDashboard
│       ├── components/
│       │   ├── RoadModal.tsx         # 5-tab Road Inspector (3D, Condition, Satellite, Nearby, Names)
│       │   ├── RoadScene.tsx         # 3D route / elevation profile & condition-colored Esri satellite view
│       │   ├── RepairPlan.tsx        # % coverage budget planner + PDF export trigger
│       │   ├── RoadCoverage.tsx      # Municipal street scan & local SegFormer upload UI
│       │   └── motion/               # Zero-dep motion primitives (Globe, Spotlight Cards, Glass Tabs, Magnetic CTA)
│       └── utils/
│           ├── repairBudget.ts       # Risk + Severity + Traffic composite ranking & allocation
│           ├── budgetReport.ts       # Executive A4 pdfmake report generator
│           ├── budget.worker.ts      # Off-main-thread PDF build worker
│           └── roadNamesClient.ts    # Session-only official/public/Google route-name client
│
├── tests/                            # Node test runner & Python verification suites
├── data/                             # Runtime alert & monitoring health JSON state
├── results/                          # Preserved validation, calibration & provenance JSON outputs
│   └── backend/                      # Backend memory, flood & heatwave validation results
├── docs/                             # Active engineering documentation
│   └── current/                      # Road Atlas, Road Coverage, Terrain & Research Gaps
├── start-local.mjs                   # Smart local launcher (port scan, health check, static serve)
└── Start-Resilio.cmd                 # One-click Windows launcher
```

```mermaid
flowchart LR
    U[Browser / React 19 UI] --> M[deck.gl + Three.js Map & 3D Views]
    U --> W[Web Workers: PDF & Ground Grid]
    U --> API[Express 5 TypeScript API]
    API --> G[Municipal Graphs & Display Snapshots]
    API --> H[Multi-Hazard & Terrain Engines]
    API --> S[Verified Survey Feed + Alerts]
    API --> N[Nominatim / Optional Google Geocoding]
    API --> V[Local SegFormer Python Worker]
```

---

## Quick Start

### Prerequisites
- **Node.js 24+** (`node -v`)
- **Python 3.10+** *(optional — only needed for local SegFormer satellite road scanning)*

### 1. Install & Build

```bash
npm run build
```

Or individually:

```bash
npm run build:backend
npm run build:frontend
```

### 2. Run Locally

**Windows (one click):**
Double-click [`Start-Resilio.cmd`](Start-Resilio.cmd).

**CLI (any OS):**
```bash
npm run start:local
```

This finds a free port between `3000–3010`, checks `/api/health`, serves the built frontend from `frontend/dist`, and prints the URL: **`http://localhost:3000/`**.

### Development Mode (hot reload)

```bash
# Terminal 1 — Backend API
npm --prefix backend-ts run dev

# Terminal 2 — Frontend Vite dev server (proxies /api, /city, /cities to :3000)
npm --prefix frontend run dev
```

---

## Environment Variables

Create a gitignored `.env` file in the repository root to customize authentication, live feeds, or Google Geocoding (loaded automatically via `dotenv`):

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `JWT_SECRET` | Recommended | 32+ char signing secret for persistent sessions (ephemeral key generated if unset). |
| `ADMIN_USERNAME` | Optional | Admin sign-in username (override default). |
| `ADMIN_PASSWORD_HASH` / `ADMIN_PASSWORD` | Optional | Bcrypt hash (recommended) or plaintext password (min 8 chars) for admin sign-in. |
| `GOOGLE_MAPS_API_KEY` | Optional | Enables live **Google Maps Geocoding REST API** route names inside the Road Inspector (requires Billing + Geocoding API enabled). When absent or unavailable, falls back seamlessly to keyless **OSM Nominatim** + official dataset tags. |
| `RESILIO_SURVEY_DIR` | Optional | Directory containing provenance-verified `<city_id>.json` road survey observations. |
| `RESILIO_DATA_DIR` | Optional | Override storage directory for `users.json` and `petitions.json` (defaults to `.local/accounts`). |
| `SNAPSHOT_AUTO_BUILD` | Optional | Set `true` to allow on-demand city graph building (defaults to `false` for fast startup). |
| `MEMORY_PROTECTION_THRESHOLD_MB` | Optional | Memory cap guard for heavy simulation jobs (default `3000`). |

> **Security & ToS:** Never commit `.env` or API keys. Google Maps lookups enforce `Cache-Control: no-store` and are displayed session-only — never scraped or persisted into the static municipal atlas.

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, version, geometry & capability flags |
| `GET` | `/cities` | Full city registry with cache readiness & segment counts |
| `GET` | `/cities/search?q=` | Search municipalities across India |
| `GET` | `/api/map-route-name/status` | Check route-name provider configuration (`google_maps` / `public_nominatim`) |
| `GET` | `/api/map-route-name?lat=&lon=` | Live reverse-geocoded route name lookup (session-only) |
| `GET` | `/api/cities/:cityId/verified-road-surveys` | Verified live field survey observations for a city |
| `GET` | `/api/road-vision` | Check whether local SegFormer model weights are installed |
| `POST` | `/api/road-vision/:city` | Run local satellite road segmentation (localhost only) |
| `POST` | `/auth/login` | Unified sign-in for standard users and administrators (`{ identifier, password }`) |
| `POST` | `/auth/register` | Create a standard user account |
| `GET` | `/auth/me` | Verify active Bearer JWT session |
| `POST` | `/petitions` | Submit a city addition request (admin review queue) |
| `GET` | `/petitions` | Admin: list all city petitions & provisioning progress |

---

## Testing

```bash
# Budget allocation, % coverage, priority ranking & PDF export generation
node --test tests/budget-report.test.mjs tests/budget-section.test.mjs

# Road coverage & Python SegFormer vision unit tests
npm run test:coverage

# Terrain screening & municipal boundary audits
npm run test:terrain

# Road Atlas UI & full-stack smoke tests
npm run test:local
```

---

## Data Honesty & Limitations

- **Scenario estimates are for exploration only:** Modeled RCI values, terrain exposure thresholds, and repair budget figures are **not** substitutes for physical pavement engineering inspections.
- **Traffic proxy transparency:** Observed AADT is used when present in road metadata; otherwise traffic priority uses a clearly labeled road-class proxy (`motorway → service` + lane count).
- **Satellite imagery:** Base tiles come from Esri World Imagery; road alignments are `© OpenStreetMap contributors`. Imagery capture dates vary.

---

## Documentation & Results

Obsolete phase-wise markdown reports and old milestone screenshots have been removed to keep the repository clean:

- [`docs/current/`](docs/current/) — Active engineering guides: Road Atlas, Road Coverage, Terrain Audit, Terrain Methods, Research Gaps
- [`results/`](results/README.md) — Preserved validation, calibration, memory, and provenance JSON result files (including [`results/backend/`](results/backend/))

---

## License

Built for urban resilience simulation and research exploration. See individual font and data notices in `frontend/public/type/` and `docs/`.
