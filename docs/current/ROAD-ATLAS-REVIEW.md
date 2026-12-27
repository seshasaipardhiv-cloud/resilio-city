# Resilio City · Interface and evidence review

Base revision [48863d8](https://github.com/seshasaipardhiv-cloud/resilio-city/commit/48863d88a443e44fbd80ae8c5790234f558baad6). This review covers the active React entry-point dependency graph, the TypeScript server and selected snapshot paths. It does not certify the simulation models, their datasets, or production behavior.

## What changed

The entry page now uses an illustrated road network with moving traffic, three interactive feature explanations, a pause control and a reduced-motion mode. It does not represent a measured city. The directory lists locations and waits for an actual snapshot before showing road scores. The map has separate scenario and result drawers, a tool strip, a persistent city switcher and controls for reopening data status and the legend. Account, petition, administration, loading and road-inspection views share the new navigation and motion styling. Existing scientific panels keep their domain-specific controls.

## Findings addressed in this patch

| Severity | Location | Original behavior and change |
|---|---|---|
| High | RoadModal.tsx, MapView.tsx | Missing evidence could show a fixed grievance ID, source, date, location, hash, confidence and a perfect audit. Missing values now display as unavailable. Removed fabricated rutting and cracking details from the pothole handlers. |
| High | MapView.tsx | Random points along straight chords looked like potholes. The disaster and repair overlays could paint the first 15 roads or every corridor. Removed random points and limited those overlays to affected segments or reported repair IDs. Removed fallback lines and unrelated coordinates. |
| High | server.ts, Landing.tsx | The directory generated road counts and condition figures from ID hashes. Search inserted 72.5, 64% budget use and today's date. The directory uses names and states. API fields use snapshot metadata or null. Cache readiness checks metadata. |
| High | server.ts, MapView.tsx | The baseline API assumed fixed distributions. A simulated connectivity chart derived values from hazard intensity or an unrelated resilience score. Missing connectivity is now explicit. Health buckets share the map's rule for closure, failure probability and condition. |
| High | RoadModal.tsx | A calculated stress in MPa lacked a physical measurement. Fixed risk improvements, cost and speedup claims were displayed without corresponding results. Removed those values. Corrected the conversion from rupees to crore from one million to ten million. |
| High | CityTransition.tsx, server.ts | A cached return could skip server city selection. A missing camera fit could cause a null dereference. The loader reselects the city, checks bounds and rejects stale work. Named analysis and facility requests reject a different active city. |
| Medium | MapView.tsx, ResilioOperationStatus.tsx | A timer impersonated a live satellite link. Unconditional weather status, validation badges and guessed freshness, worker counts, facility counts, ETA and successful repairs lacked supporting responses. Removed these fallbacks in the reviewed paths. |
| Medium | MapView.tsx, gis_pipeline.ts | Pothole clicks called an undefined camera function. Search could match the first record with an undefined ID. A point could be treated as a path. Coordinates were corrected for bounds but left transposed in geometry. Fixed these cases and checked interior vertices. |
| Medium | App.tsx, AuthPage.tsx, Landing.tsx | Back and forward could retain the wrong city, old credentials could mask a new session and search results could accumulate across queries. History now drives selection, stored sessions use the verification endpoint and stale searches cancel. |
| Medium | PetitionPage.tsx, AdminDashboard.tsx | Both promised email delivery after the service was removed. They now describe the review state. The admin page distinguishes a failed initial request from an empty queue. |
| Medium | MapView.tsx, CityTransition.tsx | Idle pages updated state every animation frame or every 40 ms. Road glow now runs only for a selection in a visible tab, with reduced motion respected. The loader advances on actual preparation stages. |

## Open issues before production

1. **Shared state across users.** The TypeScript backend retains a process-wide activeCity. Guarding named reads helps, but simulation, optimization and other routes still need isolated scenario IDs and server-side ownership checks. Two tabs can interfere. Test concurrent sessions with different cities before any municipal pilot.
2. **Synthetic baselines can survive in stored snapshots.** In city_snapshot_service.ts and display_snapshot_service.ts, missing fields can become 85 or a derived percentage. The header-only fallback is excluded from the new summary paths. Older persisted snapshots still need explicit provenance, regeneration and field-level validation. The reset path uses class-based estimates and seeded noise.
3. **Scientific claims need evidence.** The presence of a model, a source name or a citation does not establish city-specific validation. The status endpoints no longer hard-code India-wide validation. Audit the individual hazard models, ground-truth coverage, forecast age and calibration before interpreting their outputs. Some legacy visualizations still use illustrative layers, assumed model parameters and technical labels. Never use this build for dispatch, evacuation or construction decisions.
4. **API compatibility.** External clients must handle nullable summary fields, the new validation status and a 409 response when the active city differs. Directory metadata availability does not guarantee successful ingestion. Repeated loads can take longer because the server must select the requested city.
5. **Documentation drift.** The README describes the older Python flow. The root build and start scripts target the TypeScript server. The current Vite development API defaults to port 3000. Python behavior was not changed.
6. **Browser and tooling.** The backend and production frontend compile. Strict frontend type checking still reports 62 unused declarations or types (TS6133 and TS6196). The in-app browser and the separate command session timed out on loopback. Visual WebGL, mobile layouts, keyboard flows and live external providers still need verification.

## Run the local app

Open `Start-Resilio.cmd` on Windows or run `npm run start:local` from this folder with Node 24 or newer. The local launcher uses loopback only, tries port 3000 first and uses 3001 if another service occupies 3000. Keep the terminal open. The site, API, city snapshots and search all use the same origin. Open `/?city=coimbatore` to go straight to the road network. Select Scenario to run a hazard or set a repair budget. The default dark map works without third-party imagery. The optional satellite and street layers require internet access.

The working directory contains a local reconstruction of the React and TypeScript runtime at the base revision. It omits remote account data, secrets, archived applications and historical Git objects. Existing GitHub accounts and petitions were never imported. New user accounts are stored in `.local/accounts`. The default signing key changes at restart, requiring a new sign-in. Administrative credentials and optional external services have not been configured.

The directory reads the packaged municipal names and road segment counts, and exposes five installed cities missing from the original list. All 59 compressed files were checked against their Git blob IDs. Four synthetic or hypothetical fixtures are excluded. Thrissur has no matching road file. The national location database is missing from the upstream runtime. Petition searches use 14 bundled place records until the full database is available. Empty emergency layers mean missing information. Dispatch and damage predictions are unsupported as operational claims.

## Verification

Run `npm --prefix backend-ts run build` and `npm --prefix frontend run build` after source changes, then restart the server. The frontend build regenerates sampled map drawings from the installed road files. These previews are for navigation only.

Run `npm run test:local` with `TEST_ALL_CITIES=1` to include all installed municipalities. The launcher checks the real HTTP health endpoint, frontend, JavaScript asset and directory. The integration test passes requests through the compiled Express app using an in-memory connection and a disposable account folder. It exercises the real handlers and worker logic.

- Six regression tests passed, including missing values, coordinate handling and cross-city requests.
- All 55 available city headers loaded. Coimbatore returned 57,203 features and 25 road search matches for Sivananda.
- Registration, login, session validation, unauthorized access rejection, the Chennai location lookup and a cross-city 409 passed.
- Tirunelveli returned 397 edge updates from a queued flood job. A zero budget selected no repairs. A ₹5 crore test plan selected 44 roads at a modelled cost of ₹4.95 crore. These are software checks, not field validation.

The review is limited to the exercised flows. Check simultaneous user sessions, individual hazard calibration, provider availability and any real-world claims before deployment.
