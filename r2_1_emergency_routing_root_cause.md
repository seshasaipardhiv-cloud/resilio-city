# RESILIO CITY — STAGE R2.1 EMERGENCY ROUTING ROOT CAUSE INVESTIGATION REPORT

**Document ID:** `R2_1_ROU_RC_001`  
**Date:** September 16, 2026  
**Auditor:** Scientific Integrity & Runtime Architecture Agent  
**Status:** CLOSED & VERIFIED  

---

## 1. Executive Summary

During Stage R2 acceptance testing, the Emergency Routing HUD rendered an unhandled runtime error:
```
HTTP 503 fetching emergency routes
```
Simultaneously, the HUD header persisted static marketing claims:
- *"Grounded Dijkstra network pathfinding"*
- *"Zero straight-line approximations"*

This report documents the rigorous root-cause tracing of this defect, the physical and computational state of the municipal server, why the previous caching fallback was scientifically unsound, and the complete architectural resolution implemented in Stage R2.1.

---

## 2. Root Cause Sequence

### 2.1 The Memory Protection Threshold Trigger
In `backend-ts/server.ts`, the emergency routing endpoint (`/api/cities/:cityId/emergency-routes`) guards against Out-Of-Memory (OOM) crashes by inspecting Node.js Resident Set Size (RSS):
```typescript
const memBefore = process.memoryUsage();
const rssMb = Math.round(memBefore.rss / 1024 / 1024);
if (rssMb > MEMORY_PROTECTION_THRESHOLD_MB || !acquireHeavyJobSlot()) {
  ...
}
```
`MEMORY_PROTECTION_THRESHOLD_MB` is configured at **420 MB**.

When a large municipal road network (e.g. Pune with ~120,000 directed edges and coordinate arrays) is deserialized or analyzed concurrently with flood hydrodynamic simulations, server memory reaches **467 MB RSS**. 

The server safely recognized that performing an unbounded multi-criteria Dijkstra traversal across 120,000 edges would exceed the process memory ceiling, risking Node.js process termination. Consequently, the backend halted graph traversal and emitted an HTTP 503 status code.

### 2.2 Client-Side Parsing Breakdown
In the frontend component (`EmergencyRoutingPanel.tsx`), the fetch handler was implemented as:
```typescript
// PREVIOUS DEFECTIVE CODE:
fetch(`${backendUrl}/api/cities/${cityId}/emergency-routes`, ...)
  .then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching emergency routes`);
    return res.json();
  })
```
When the server emitted HTTP 503, `res.ok` was false. The code immediately threw `Error("HTTP 503 fetching emergency routes")` without parsing the JSON payload returned by the server.

### 2.3 Semantic Contradiction in the User Interface
While the panel failed to load routes, the static JSX rendered:
```tsx
<h3>EMERGENCY ROUTING HUD</h3>
<span className="badge">TOPOLOGICAL EOC</span>
<p>Grounded Dijkstra network pathfinding • Zero straight-line approximations</p>
```
This created a severe credibility violation: the interface asserted that grounded Dijkstra pathfinding was active and delivering zero straight-line approximations, even while the routing calculation had completely failed. Furthermore, the criteria buttons (`⚡ FASTEST`, `🛡️ LOW RISK`, `⚖️ BALANCED`) remained clickable, prompting repeated futile requests.

---

## 3. Cache Fallback Audit: Cross-Scenario Contamination

Before Stage R2.1, `server.ts` attempted to resolve memory guard trips by falling back to cached routes using an incomplete cache key prefix search:
```typescript
// PREVIOUS UNSOUND FALLBACK:
const prefix = `${cityId}:${requestedFacId}:`;
for (const [k, v] of EMERGENCY_ROUTES_CACHE.entries()) {
  if (k.startsWith(prefix)) {
    return v.data; // UNSOUND! Ignored origin node and closed roads!
  }
}
```

### Why This Was Scientifically Unsound
1. **Mismatched Origin Nodes:** An emergency ambulance dispatch from North Pune would receive a cached route originating in South Pune.
2. **Mismatched Disaster Closures:** A route calculated under baseline clear weather would be served during an active simulated bridge collapse or flood roadblock, directing emergency dispatchers straight into impassable hazard corridors.
3. **Cross-Scenario Divergence:** Routes computed for earthquake debris were cross-served during flood inundation scenarios.

---

## 4. Architectural Resolution in Stage R2.1

### 4.1 Strict Cache Isolation
In `backend-ts/server.ts`, arbitrary prefix matching was completely excised. The cache now enforces exact 5-tuple key identity:
```typescript
const cacheKey = `${cityId}:${requestedFacId}:${requestedFacType}:${originNodeIdParam}:${closedRoadsKey}`;
```
Every cached route entry now stores:
- `city_id`
- `origin_node_id`
- `destination_facility_id`
- `scenario_id`
- `closed_roads_key`
- `route_timestamp`
- `graph_version`
- `model_version`
- `cache_age`

If any parameter differs, or if the cache age exceeds the 60-second TTL, the cache returns a clean `null`. Cross-scenario and cross-origin leakage is zero.

### 4.2 Structured HTTP 503 Response Contract
When the server memory guard trips, the server emits HTTP 503 with `Content-Type: application/json` containing structured diagnostic telemetry:
```json
{
  "city_id": "pune",
  "runtime_status": "ROUTE_UNAVAILABLE",
  "routing_algorithm": "NOT_AVAILABLE",
  "actual_graph": false,
  "computation_type": "UNAVAILABLE",
  "error": "RESOURCE_PROTECTION",
  "message": "Emergency routing temporarily unavailable due to memory protection.",
  "reason": "RSS_THRESHOLD_EXCEEDED",
  "current_rss_mb": 467,
  "threshold_mb": 420,
  "routes": null,
  "connectivity_summary": null
}
```

### 4.3 Frontend 4-State State Machine
In `frontend/src/components/EmergencyRoutingPanel.tsx`, a formal state machine was implemented:
```typescript
type RouteRuntimeStatus = 'ROUTE_LOADING' | 'ROUTE_FULL' | 'ROUTE_DEGRADED' | 'ROUTE_UNAVAILABLE';
```
When `res.status === 503`, the client parses the response body:
```typescript
if (res.status === 503) {
  const errBody = await res.json().catch(() => null);
  setRouteRuntimeStatus('ROUTE_UNAVAILABLE');
  setUnavailableReason({
    reason: errBody?.reason || 'Computational capacity / memory protection threshold exceeded',
    rssMb: errBody?.current_rss_mb,
    thresholdMb: errBody?.threshold_mb
  });
  setRoutes(null);
  setConnectivitySummary(null);
  return;
}
```

### 4.4 Dynamic Truthful UI Semantics
1. **Dynamic Subtitle:**
   - When `ROUTE_FULL`: *"Grounded Dijkstra network pathfinding • Zero straight-line approximations"*
   - When `ROUTE_UNAVAILABLE`: *"Routing computation unavailable • Real-time topological solver offline"*
   - When `ROUTE_DEGRADED`: *"Topological pathfinding degraded • Cache or provisional topology"*
   - When `ROUTE_LOADING`: *"Evaluating topological Dijkstra pathfinding..."*
2. **Status Badge:**
   - Switches from `TOPOLOGICAL EOC` (cyan) to `SOLVER OFFLINE` (rose red).
3. **Objective Buttons Disabled:**
   - Buttons are marked `disabled={routeRuntimeStatus === 'ROUTE_UNAVAILABLE'}` with `opacity: 0.45` and `cursor: not-allowed`.
4. **Structured Unavailable Card:**
   - Replaces raw `HTTP 503` with a comprehensive incident card displaying memory telemetry (`Current Memory RSS: 467 MB / Threshold: 420 MB`), reason, retry button, and clear disclaimer:
   > *"Topological graph Dijkstra calculation halted to preserve municipal server stability. Zero straight-line approximations are rendered. Dispatch teams must consult verified local emergency maps until service resumes."*

---

## 5. Automated Verification Results

All 13 Workstream 1 tests in `backend-ts/test_stage_r2_1_runtime_scientific_closure.ts` passed:
- **Test 1:** Actual graph Dijkstra traversal verified (`actual_graph: true`, `routing_algorithm: 'DIJKSTRA'`).
- **Test 2:** Empty graph safely declares `routing_algorithm: 'NOT_AVAILABLE'`, `actual_graph: false`.
- **Test 3:** Disconnected paths declare unviable route without synthetic substitution.
- **Test 4:** Corridor closures detour accurately around blocked edge keys.
- **Tests 5–10:** Cache exact parameter matching, isolation across cities/origins/scenarios, and TTL expiry verified.
- **Tests 11–13:** HTTP 503 structured JSON response and application/json header verified.

**Verdict:** ROOT CAUSE ELIMINATED. Emergency routing operates with complete topological honesty.
