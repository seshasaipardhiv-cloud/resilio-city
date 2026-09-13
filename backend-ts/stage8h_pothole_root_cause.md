# STAGE 8H — POTHOLE PURPLE-LAYER ROOT CAUSE ANALYSIS

## ROOT CAUSE DIAGNOSIS

The root cause of the user-reported symptom "Pothole filter/button is enabled, but roads are not visually turning purple" was diagnosed as **four converging issues**:

---

## Cause 1 — No Polyline Geometry Returned (CRITICAL)

**Symptom**: `/pothole-filter` API returned corridor objects but the geometry field was absent in earlier implementations.

**Root Cause**: The `RoadCorridorAggregator` was not populating the `geometry` field from constituent edge coordinates extracted from the road network graph.

**Fix**: Updated `road_corridor_aggregator.ts` to extract `e.geometry` (polyline coordinates in `[lon, lat]` format) for each edge in a connected component, and pack them into a `MultiLineString` GeoJSON geometry.

---

## Cause 2 — Frontend Used ScatterplotLayer (Point Circles) Instead of PathLayer

**Symptom**: Even when corridor data was present, the visualization showed dot circles at single points, not colored road polylines.

**Root Cause**: The pothole corridor rendering code used `ScatterplotLayer` (point markers) instead of `PathLayer` (polyline renderer). Deck.gl `ScatterplotLayer` renders at a single `[lon, lat]` position and cannot trace road geometry.

**Fix**: Replaced the `ScatterplotLayer` with two dedicated `PathLayer` instances:
- `pothole-roads-glow`: Wide (16px) soft glow layer
- `pothole-roads-core`: Vivid (8px) clickable purple polyline layer

---

## Cause 3 — Point Coordinates Fell Back to [0,0] (Gulf of Guinea)

**Symptom**: The `ScatterplotLayer` `getPosition` callback looked up `cityRoadConditions` for observation coordinates, but this was an empty array when `showRoadConditionLayer` was false.

**Root Cause**: `cityRoadConditions` is only populated when `showRoadConditionLayer` is active. Since the pothole layer is independent, `cityRoadConditions` was always empty when the pothole filter was toggled, causing `obs ? [obs.longitude, obs.latitude] : [0, 0]` to return `[0, 0]` — which places all markers in the Atlantic Ocean.

**Fix**: With the switch to `PathLayer` driven by MultiLineString geometry from the API, no fallback lookup into `cityRoadConditions` is required. Geometry is self-contained in the corridor object.

---

## Cause 4 — Duplicate JSON Key Clobbered stale_corridors Count

**Symptom**: The API response had `stale_corridors` set twice — once to `stale.length` (a number) and once to `stale` (the array). JavaScript object literal with duplicate key: the last value wins, so it was an array.

**Root Cause**: JavaScript/TypeScript object literal allows duplicate keys silently. The frontend data hook checked `res.data?.stale_corridors ?? []` which worked, but the test gate logic failed because `typeof stale_corridors !== 'number'`.

**Fix**: Renamed the array form to `stale_corridor_details` in the API response. The numeric count `stale_corridors` is now unambiguous.

---

## Cause 5 — Frontend Data Hook Hardcoded Old Response Shape

**Symptom**: The data hook used `res.data?.pothole_corridors ?? []` and `res.data?.stale_corridors ?? []`, not `res.data?.corridors`, which is the canonical field in the Section 22 API contract.

**Root Cause**: Mismatch between API contract evolution and frontend data parsing.

**Fix**: Updated the hook to prefer `res.data?.corridors` (the canonical field) and fall back gracefully to the legacy `pothole_corridors` + `stale_corridor_details` structure.

---

## Render Pipeline After Fix

```
Real Pothole Record (GHMC / KartaView / OSM Survey)
         ↓
RoadConditionIngestionEngine.getObservationsForCity()
         ↓
RoadCorridorAggregator.getCorridors()  → MultiLineString geometry
         ↓
/api/cities/:cityId/road-corridors/pothole-filter
  → corridors[].render_state = 'PURPLE' | 'YELLOW'
  → corridors[].geometry.type = 'MultiLineString'
  → corridors[].geometry.coordinates = [[lon,lat], ...]
         ↓
Frontend MapView.tsx useEffect → setCityCorridor(corridors)
         ↓
potholeEdgeColorMap: Map<edgeId, [147, 51, 234, 255]>  (PURPLE)
         ↓
layers memo → pothole-roads-glow PathLayer (16px glow)
           → pothole-roads-core PathLayer (8px vivid purple)
         ↓
Deck.gl renders VIVID PURPLE ROADS on map canvas
         ↓
User clicks road → RoadModal opens with Section 5 telemetry
```

---

## Verification

Computer-Vision pixel analysis on `pothole_on_purple.png` must detect:
- `SCREENSHOT_PURPLE_PIXELS >= 50`
- `MAX_CONTINUOUS_PURPLE_RUN >= 5px`
- `PURPLE_ROAD_VISUALLY_CONFIRMED = true`

Authored: Stage 8H Root Cause Analysis — 2026-09-13
