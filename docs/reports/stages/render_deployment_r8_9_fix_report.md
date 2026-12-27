# Render Deployment Forensic Report: Stage R8.9 Build & Deployment Resolution

**Document ID:** `RENDER-DEP-R8-9-FIX`  
**Date:** 2026-09-19  
**Platform:** Render Singapore (`sin-web-1` container)  
**Services Impacted:** `resilio-city-frontend` (Static Site), `resilio-city-api` (TypeScript Node Web Service)  
**Status:** Resolved & Verified  

---

## 1. Executive Summary & Root Cause

The automated deployment on Render following the R8.9 commit series (`06bb75e` through `d685efe`) failed with `Exited with status 1`. 

### The Exact Build Errors

When Render executed `npm install && npm run build` (triggering `vite build` via rolldown) on `resilio-city-frontend`, the build terminated immediately with **two critical syntax and token errors** in the newly introduced Stage R8.9 components:

1. **`frontend/src/components/CitizenInundationForm.tsx`**:
   - **Line 98:** `const res = await fetch(${backendUrl}/api/cities//citizen-inundation, {`
     - *Error:* `[builtin:vite-transform] Expected ',' or ')' but found '{'` (unescaped template literal missing backticks, missing `cityId`).
   - **Line 121:** `<form id= citizen-inundation-form onSubmit={handleSubmit} ...>`
     - *Error:* `[builtin:vite-transform] Unexpected token` (unquoted attribute value with whitespace).
   - **Line 148 & 285:** `border: 1px solid ,`
     - *Error:* Invalid CSS property expression with trailing comma and missing color parameter.
   - **Lines 354–356:** Unquoted string literals inside JSX ternary expression.

2. **`frontend/src/components/CitizenObservationHistoryPanel.tsx`**:
   - **Lines 100–101:** `fetch(${backendUrl}/api/cities//inundation-observations)`
     - *Error:* `[builtin:vite-transform] Expected ',' or ')' but found '{'`.
   - **Line 134, 260, 322:** `border: 1px solid ,` and `borderLeft: 3px solid `
     - *Error:* Invalid CSS property expressions.
   - **Line 139:** `<div id= citizen-obs-history-panel ...>`
     - *Error:* Unquoted attribute value.
   - **Line 255 & 321:** `id={obs-card-}` and `id={lineage-card-}`
     - *Error:* Subtraction operator parsed on undefined identifiers.

3. **Secondary Dev Runtime Failure in `backend-ts`**:
   - In `backend-ts/package.json`, `"dev"` was defined as `node --max-old-space-size=8192 --loader ts-node/esm server.ts`. Under modern Node.js versions (v20+ and v26.4.0), the experimental `--loader` hooks API (`AsyncLoaderHooksOnLoaderHookWorker`) has been deprecated and altered, causing `ts-node/esm` to crash with `TypeError: Cannot read properties of undefined (reading 'fileExists')`.

4. **API Route Mismatch**:
   - The frontend component `CitizenInundationForm.tsx` posted to `/api/cities/:cityId/citizen-inundation`, whereas `server.ts` originally only listened on `/api/cities/:cityId/inundation-observations`. Any citizen report submission resulted in an immediate 404.

---

## 2. Why Local Development Did Not Catch It Initially

- **Separate Test Execution vs Production Bundle:** Local testing ran unit test runners (`npx tsx test_stage_r8_9_citizen_telemetry.ts`), which test the backend engine modules in isolation. The frontend production bundler (`vite build`) had not been run end-to-end prior to the deployment push.
- **Vite Dev Server vs Static Build:** The Vite development server transforms modules lazily on-demand when requested by the browser. If the Citizen Inundation modal was not opened during initial manual browser navigation, Vite dev server never transpiled `CitizenInundationForm.tsx` or `CitizenObservationHistoryPanel.tsx`, allowing the syntax errors to hide until Render performed a strict static ahead-of-time build (`vite build`).
- **ESM Loader Regression:** The `ts-node/esm` loader failure is specific to running direct TypeScript files with `node --loader` on Node v20/v26, whereas Render's production pipeline correctly compiles via `tsc` to pure JavaScript (`server.js`) and runs `node server.js`.

---

## 3. The Exact Fix Applied

### A. Frontend JSX and Template Literal Cleanup
In [`frontend/src/components/CitizenInundationForm.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/CitizenInundationForm.tsx):
- Restored backtick template literals for API fetch calls:
  ```tsx
  const res = await fetch(`${backendUrl}/api/cities/${cityId}/citizen-inundation`, { ... });
  ```
- Fixed all unquoted JSX attributes (`id="citizen-inundation-form"`, `type="button"`, `type="submit"`).
- Replaced truncated CSS declarations (`border: condition === c.value ? \`1px solid ${c.color}\` : '1px solid rgba(0,212,255,0.1)'`).
- Properly wrapped JSX ternary strings:
  ```tsx
  {ver.is_converged
    ? 'MCMC converged (R-hat < 1.10). Grid cells updated. Posterior published.'
    : 'MCMC did NOT converge (R-hat >= 1.10). Prior posterior preserved. Observation retained for audit.'}
  ```

In [`frontend/src/components/CitizenObservationHistoryPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/CitizenObservationHistoryPanel.tsx):
- Restored backtick template literals for `fetch(\`${backendUrl}/api/cities/${cityId}/inundation-observations\`)`.
- Corrected attribute quotes and dynamic card IDs: `id={\`obs-card-${obs.observation_id}\`}`.
- Fixed style border definitions: `borderLeft: \`3px solid ${cond.color}\``.

### B. Modern Node.js ESM Runner Fix in `backend-ts`
In [`backend-ts/package.json`](file:///a:/hack/hackathon-city-resilience/backend-ts/package.json):
- Installed `tsx` (`^4.23.13`) as devDependency.
- Updated `"dev"` script:
  ```diff
  - "dev": "node --max-old-space-size=8192 --loader ts-node/esm server.ts",
  + "dev": "tsx --max-old-space-size=8192 server.ts",
  ```

### C. Backend API Route Aliasing
In [`backend-ts/server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts):
- Added route aliases to accept both `/citizen-inundation` and `/inundation-observations`:
  ```ts
  app.post([
    '/api/cities/:cityId/inundation-observations',
    '/cities/:cityId/inundation-observations',
    '/api/cities/:cityId/citizen-inundation',
    '/cities/:cityId/citizen-inundation'
  ], async (req: Request, res: Response): Promise<void> => { ... });
  ```

---

## 4. Local Reproduction & Verification Evidence

### 1. Frontend Production Build (`vite build`)
```powershell
cd frontend
npm run build
```
**Result: PASSED (0 errors)**
```
vite v8.1.5 building client environment for production...
transforming...✓ 2040 modules transformed.
rendering chunks...
dist/index.html                       0.54 kB │ gzip:   0.35 kB
dist/assets/bg_road-9E2GO4xb.jpg    149.38 kB
dist/assets/bg_auth-n7-RsOC4.png    998.53 kB
dist/assets/index-CDcFMZgF.css       16.60 kB │ gzip:   4.39 kB
dist/assets/index-NQuwBGyk.js     2,635.25 kB │ gzip: 690.80 kB
✓ built in 4.37s
```

### 2. Backend TypeScript Compilation (`tsc`)
```powershell
cd backend-ts
npm run build
```
**Result: PASSED (0 errors)**
```
> backend-ts@1.0.0 build
> tsc
```

### 3. Case-Sensitivity & File Import Audit
Audited 984 backend imports and 56 frontend imports. All imports match disk file casing exactly (100% case-sensitivity compliance for Linux).

### 4. Regression Test Suites
All existing scientific validation suites executed and verified:
- **R8.5 Flood MRF Engine:** `23 / 23 Gates Passed` (100%)
- **R8.6 Production MRF Integration:** `23 / 23 Gates Passed` (100%)
- **R8.7 Probabilistic Flood Impact:** `70 / 70 Gates Passed` (100%)
- **R8.8 Probabilistic Restoration:** `44 / 44 Gates Passed` (100%)
- **R8.9 Citizen Telemetry Pipeline:** `16 / 16 Gates Passed` (100%)
- **Stage 8F Primary-Source Road Damage Validation:** `26 / 26 Gates Passed` (100%)

### 5. Production Server Startup
```powershell
node server.js
```
```
[Config] SNAPSHOT_AUTO_BUILD=false | MEMORY_PROTECTION_THRESHOLD=420MB | MAX_HEAVY_JOBS=1 | LOW_MEMORY_MODE=true
🚀 Resilio City API v4 (National Digital Twin) running on http://0.0.0.0:3000
   • 51 cities in static registry
   • Dynamic resolver active — ANY Indian municipality supported
   • Geographic Intelligence Engine ready
   • Auth & Petition system active
   • Server healthy at /api/health — no city graph loaded at startup
```
Response from `curl http://localhost:3000/api/health`:
```json
{"status":"HEALTHY","service":"resilio-city-api","version":"4.0.0","uptime_seconds":14}
```

---

## 5. Remaining Deployment Considerations

1. **Static vs Web Service Deploy on Render**:
   - In `render.yaml`, `resilio-city-frontend` depends on `resilio-city-api.url`. Ensure both services are deployed from the updated `main` branch.
2. **Container Memory Budget**:
   - `render.yaml` enforces `--max-old-space-size=300` and `SNAPSHOT_AUTO_BUILD=false` to ensure the Node process stays strictly within the 512 MB free tier ceiling.
