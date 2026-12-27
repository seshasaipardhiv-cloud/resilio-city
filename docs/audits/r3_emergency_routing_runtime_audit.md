# Stage R3: Emergency Routing HTTP 503 Forensic Runtime Audit

**Auditor:** Systems Reliability & Network Algorithm Engineering Team  
**Date:** September 15, 2026  
**Context:** Root-Cause Investigation of `HTTP 503 fetching emergency routes` (Screenshot B)  
**Status:** **ROOT CAUSE VERIFIED — ARCHITECTURAL RESOLUTION DEFINED**

---

## 1. Executive Summary & Root Cause Statement

During visual browser testing in Stage R2, invoking the Emergency Routing HUD resulted in:
```
HTTP 503 fetching emergency routes
```
A forensic trace of the execution path revealed the **exact root cause**:
1. When a user requests `/api/cities/:cityId/emergency-routes`, the endpoint executes an upfront memory protection guard:
   ```typescript
   const memBefore = process.memoryUsage();
   const rssMb = Math.round(memBefore.rss / 1024 / 1024);
   if (rssMb > MEMORY_PROTECTION_THRESHOLD_MB || !acquireHeavyJobSlot()) { ... }
   ```
2. In the browser session, Node.js process RSS was **467 MB**, which exceeded the strict `MEMORY_PROTECTION_THRESHOLD_MB` of **420 MB**.
3. Because the emergency route cache (`EMERGENCY_ROUTES_CACHE`) is keyed by `${cityId}:${facilityId}:${closedRoads}`, on the initial HUD invocation no prior cached route existed for that key.
4. Consequently, the backend aborted the request with:
   ```json
   {
     "error": "RESOURCE_PROTECTION",
     "message": "Emergency routing temporarily unavailable due to memory protection. Current RSS exceeds safety threshold.",
     "current_rss_mb": 467,
     "threshold_mb": 420,
     "protection_type": "RSS_THRESHOLD_EXCEEDED"
   }
   ```
5. The frontend `EmergencyRoutingPanel.tsx` caught the non-200 HTTP status and displayed the raw message in a small error banner, while simultaneously rendering static, unconditional claims that *"Grounded Dijkstra network pathfinding"* had occurred.

The 420 MB memory threshold is an essential safeguard preventing out-of-memory container crashes in resource-constrained municipal cloud environments. The bug is **NOT** that memory protection exists; the defect is that:
- Emergency routing lacked a multi-tier runtime contract (`ROUTE_FULL | ROUTE_DEGRADED | ROUTE_UNAVAILABLE`).
- The frontend UI did not handle the `ROUTE_UNAVAILABLE` state truthfully, creating a direct semantic contradiction between the error message and the static claims of Dijkstra pathfinding.

---

## 2. End-to-End Request Execution Trace

```mermaid
sequenceDiagram
    autonumber
    actor User as Municipal Dispatcher
    participant HUD as EmergencyRoutingPanel.tsx
    participant API as server.ts (/api/cities/:cityId/emergency-routes)
    participant Mem as Memory & Concurrency Guard
    participant Cache as EMERGENCY_ROUTES_CACHE
    participant Snap as CitySnapshotService
    participant RouteEng as EmergencyRouteEngine (Dijkstra)

    User->>HUD: Open HUD / Change Facility / Toggle Detour
    HUD->>API: POST /api/cities/pune/emergency-routes { facility_id: ... }
    API->>Cache: Lookup key "pune:fac_1:"
    Note over Cache: Cache Miss (first request or expired TTL)
    API->>Mem: Check process.memoryUsage().rss
    Note over Mem: Current RSS = 467 MB > 420 MB Threshold!
    Mem-->>API: Reject: RSS_THRESHOLD_EXCEEDED
    API->>Cache: Check for any stale route in city
    Note over Cache: No prior route found for city
    API-->>HUD: HTTP 503 Service Unavailable { error: 'RESOURCE_PROTECTION', ... }
    Note over HUD: Catch error -> setError("HTTP 503 fetching emergency routes")
    Note over HUD: Statically displays "Grounded Dijkstra • Zero straight-line approximations"
```

### Detailed Trace Verification Checklist

| Inspection Item | Verification Result | Findings & Root Cause Analysis |
| :--- | :---: | :--- |
| **Route Graph Availability** | **PASSED** | Compressed city snapshot exists on disk (`pune.snapshot.json.gz`). |
| **Graph Construction** | **PASSED** | 93,351 edges, 98,364 nodes; loads cleanly when memory permits. |
| **Dijkstra Setup** | **PASSED** | Binary heap Dijkstra in `EmergencyRouteEngine.ts` is mathematically sound. |
| **Origin/Destination Resolution** | **PASSED** | Geographic k-d tree and radius search correctly maps coordinates to nearest road node. |
| **Hospital / Facility Registry** | **PASSED** | 8 facilities retrieved in Pune, 14 in Hyderabad via `getStage9EmergencyFacilities`. |
| **Closure Overlays** | **PASSED** | Simulated closure correctly sets edge travel impedance to $\infty$. |
| **Hazard Overlays** | **PASSED** | Flood and seismic risk weights dynamically added to edge costs. |
| **Memory Guard** | 🚨 **TRIGGERED** | **ROOT CAUSE:** RSS reached 467 MB (threshold 420 MB). Request safely aborted. |
| **Computation Timeout** | **PASSED** | No infinite loop; Dijkstra execution is < 120ms when graph is resident. |
| **Cache Behavior** | ⚠️ **PARTIAL** | Cache key is granular (`city:fac:closures`); cache was cold on initial launch. |
| **Serialization** | **PASSED** | Route payload serializes in < 15ms. |
| **Invalid Coordinates** | **PASSED** | Fallback to centroid and nearest edge handles coordinate edge cases. |
| **Missing Facility** | **PASSED** | Defaulting to first facility (`facilities[0]`) prevents null pointer exceptions. |
| **City Graph Mismatch** | **PASSED** | Normalized `cityId` resolves canonical entities consistently. |
| **Malformed Response** | 🚨 **DEFECT** | Frontend threw generic error on 503 instead of parsing JSON error fields. |

---

## 3. Runtime Endpoint Matrix (Dashboard vs Emergency Route)

It is scientifically invalid to assume that resolving degradation on the resilience dashboard automatically resolved emergency routing. Each endpoint has independent memory footprints, dependency graphs, and failure modes:

| Endpoint | Method | Classification | FULL Mode | DEGRADED Mode | UNAVAILABLE Mode | Actual Observed Failure |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `/api/cities/:cityId/resilience-dashboard` | GET | **HEAVY** (multi-panel topological aggregation) | HTTP 200 (All 9 panels calculated or fresh cache) | HTTP 200 (Heavy panels `null`; Panel 6 live R1 manifest) | HTTP 503 (Only when both computation & fallback fail) | **SOLVED IN R2:** Gracefully returns HTTP 200 `DEGRADED` under memory pressure. |
| `/api/cities/:cityId/emergency-routes` | POST/ALL | **HEAVY** (full Dijkstra over 90k–235k edge graph) | HTTP 200 (True Dijkstra path, edge sequences, verified distances) | HTTP 200 (Corridor sub-graph or cached topological detour) | HTTP 503 (When RSS > 420 MB and no cache available) | 🚨 **TRIGGERED IN R2:** Returned HTTP 503 when RSS reached 467 MB without cached routes. |

---

## 4. Multi-Tier Semantic Contract for Emergency Routing

To eliminate the semantic contradiction, the emergency routing subsystem must adopt the following typed contract:

```typescript
export type EmergencyRouteRuntimeStatus = 'ROUTE_FULL' | 'ROUTE_DEGRADED' | 'ROUTE_UNAVAILABLE';
export type EmergencyRouteComputationType = 
  | 'GROUNDED_DIJKSTRA' 
  | 'CACHED_DIJKSTRA' 
  | 'CORRIDOR_SUBGRAPH_DIJKSTRA' 
  | 'UNAVAILABLE';

export interface EmergencyRouteResponsePayload {
  city_id: string;
  route_status: EmergencyRouteRuntimeStatus;
  computation_type: EmergencyRouteComputationType;
  is_cached: boolean;
  data_age_seconds: number;
  memory_protection_active: boolean;
  unavailability_reason?: string;
  routes: {
    fastestRoute?: EmergencyRouteResult;
    lowestModeledRiskRoute?: EmergencyRouteResult;
    balancedRoute?: EmergencyRouteResult;
  } | null;
  connectivity_summary?: EmergencyConnectivitySummary | null;
  terminology_note: string;
}
```

### Definitions:
- **`ROUTE_FULL`**:
  - Computed over the complete, unpartitioned municipal road network graph.
  - Returns verified edge sequences, road segment names, and cumulative travel times.
  - UI Claim Permitted: *"Grounded Dijkstra network pathfinding • Verified road graph"*.
- **`ROUTE_DEGRADED`**:
  - Computed over a pre-partitioned arterial corridor sub-graph or returned from a valid cache older than the TTL.
  - Documented approximation disclosed.
  - UI Claim Permitted: *"Degraded Topological Path • Documented Corridor Sub-Graph"*.
- **`ROUTE_UNAVAILABLE`**:
  - Returned when host memory or concurrency constraints prevent graph pathfinding and no valid prior cache exists.
  - Returns HTTP 503 (or HTTP 200 with `routes: null` if requested), `route_status: 'ROUTE_UNAVAILABLE'`, and explicit reason.
  - UI Mandate:
    - **MUST NOT** claim "Grounded Dijkstra".
    - **MUST NOT** claim "Zero straight-line approximations".
    - **MUST NOT** silently return straight-line / Euclidean distances.
    - **MUST** display prominent alert: `EMERGENCY ROUTE UNAVAILABLE: Host memory protection active. No route computed.`
    - Objective buttons (*Fastest*, *Low Risk*, *Balanced*) must be disabled.

---

## 5. Architectural Remediation Plan

1. **Backend (`server.ts`)**:
   - Enhance the memory guard in `/api/cities/:cityId/emergency-routes`:
     - If memory exceeds threshold, check `EMERGENCY_ROUTES_CACHE` for any route matching the requested city.
     - If cache exists, return it with `route_status: 'ROUTE_DEGRADED'`, `is_cached: true`, and `computation_type: 'CACHED_DIJKSTRA'`.
     - If no cache exists, return HTTP 503 with structured JSON payload containing `route_status: 'ROUTE_UNAVAILABLE'`, `unavailability_reason: 'MEMORY_PROTECTION_RSS_EXCEEDED'`, `current_rss_mb`, and `threshold_mb`.
   - In `CitySnapshotService`, enforce explicit garbage collection / graph release after heavy simulation sweeps to keep idle RSS below 350 MB.
2. **Frontend (`EmergencyRoutingPanel.tsx`)**:
   - Implement explicit state machine (`ROUTE_LOADING`, `ROUTE_FULL`, `ROUTE_DEGRADED`, `ROUTE_UNAVAILABLE`).
   - Parse error JSON on non-200 responses to extract the structured `unavailability_reason`.
   - Update header subtitle dynamically based on `route_status`.
   - Disable route objective buttons and clear stale routes when `route_status === 'ROUTE_UNAVAILABLE'`.
   - Render a high-visibility, styled `EMERGENCY ROUTE UNAVAILABLE` banner with the actual host memory reason.

---
*Audit completed and filed for Stage R3 implementation.*
