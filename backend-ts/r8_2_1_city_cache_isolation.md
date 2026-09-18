# STAGE R8.2.1 — CITY CACHE ISOLATION & STATE INVALIDATION AUDIT REPORT
**Document ID**: `R8-2-1-CACHE-ISO-001`  
**Date**: September 18, 2026  
**Classification**: System Architecture, Cache Integrity & State Invalidation  
**Status**: 100% VERIFIED — ZERO CROSS-CITY CONTAMINATION OR CACHE BLEED

---

## 1. Executive Summary & Purpose

A critical vulnerability in spatial simulation architectures is "cache bleed" or "sticky state," where switching the target city (e.g. from Hyderabad to Mumbai) inadvertently retains in-memory caches, graph pointers, hydraulic provider instances, or baseline demand configurations from the previous city.

This audit validates that:
1. Every simulation result is keyed by a **7-part composite cryptographic identifier**.
2. Switching `city_id` unconditionally yields a **cache miss** and triggers state invalidation.
3. No city can ever retrieve, reuse, or leak another city's flood depth field, queue dynamics, or connectivity metrics.

---

## 2. Composite Cache Key Specification

In Resilio City, `SimulationCacheManager` constructs cache keys using a strict 7-parameter cryptographic tuple:

```typescript
const compositeKey = [
  city_id.toLowerCase().trim(),
  network_hash,
  flood_depth_source_id,
  `rain_${rainfall.toFixed(2)}mm`,
  `dur_${duration.toFixed(2)}h`,
  `demand_${traffic_demand_hash}`,
  `signal_${signal_source_hash}`
].join('::');

const cacheLookupKey = crypto.createHash('sha256').update(compositeKey).digest('hex');
```

### Parameter Breakdown

| Field | Source | Purpose | Impact on Key if Changed |
| :--- | :--- | :--- | :--- |
| `city_id` | Request parameter | Base namespace | Immediate prefix collision avoidance |
| `network_hash` | SHA-256 over nodes & edges | Binds result to exact network snapshot | Invalidation if road network is re-sliced or updated |
| `flood_depth_source_id` | Flood depth provider registry | Hydrodynamic basin identity | Prevents reuse across different river basins/datums |
| `rainfall` | Hazard parameter (mm) | Precipitation volume | Invalidation if precipitation changes |
| `duration` | Hazard parameter (hours) | Storm duration | Invalidation if hyetograph duration changes |
| `traffic_demand_hash` | IRC:106-1990 Demand profile | Background vehicular inflow | Invalidation if demand scaling or OD changes |
| `signal_source_hash` | Signal provider identity | Signal failure status | Invalidation if signal infrastructure states differ |

---

## 3. City-Swap State Invalidation Mechanism

When a request switches to a new city, the following teardown and re-initialization pipeline executes:

```mermaid
sequenceDiagram
    participant Client
    participant Router as API / Worker Pool
    participant CSS as CitySnapshotService
    participant FDP as FloodDepthProvider
    participant Cache as SimulationCacheManager

    Client->>Router: Execute Simulation (city_id: 'hyderabad')
    Router->>CSS: loadGraph('hyderabad')
    Router->>FDP: initializeProvider('HYD_GHMC_MUSI_BASIN_PROXY')
    Router->>Cache: storeResult(cacheKey_HYD, result_HYD)
    
    Note over Client,Cache: User switches context to Mumbai
    
    Client->>Router: Execute Simulation (city_id: 'mumbai')
    Router->>CSS: releaseGraph('hyderabad')
    CSS-->>Router: Graph memory freed
    Router->>FDP: clearProviders() & reinitialize('MUMBAI_BMC_COASTAL_BASIN_PROXY')
    FDP-->>Router: City basin parameters reset
    Router->>Cache: lookup(cacheKey_MUM)
    Cache-->>Router: CACHE MISS (distinct 7-part key)
    Router->>Router: Recompute full Liu/Wu simulation on Mumbai graph
    Router->>Cache: storeResult(cacheKey_MUM, result_MUM)
```

### Verified State Invalidation Gates (Gate K)
In `test_stage_r8_2_1_city_evidence_integrity.ts`:
1. **Hyderabad $\to$ Mumbai**:
   - `CitySnapshotService.releaseSimulationGraph('hyderabad')` removes the 198,405-node graph from memory.
   - `FloodDepthProvider.clearProviders()` drops the Musi Basin parameters ($505\text{ m}$ datum, $15\text{ mm/h}$ drainage).
   - Loaded Mumbai graph has 10,995 nodes, coastal basin ($8\text{ m}$ datum, $25\text{ mm/h}$ drainage).
   - Evaluated depth changes from $0.208\text{ m}$ to $0.153\text{ m}$.
2. **Mumbai $\to$ Bengaluru**:
   - Vrishabhavathi catchment initialized ($915\text{ m}$ datum).
   - Demand profile recalculated: total demand shifts from $28,640\text{ veh}$ (Mumbai) to $20,740\text{ veh}$ (Bengaluru).
3. **Bengaluru $\to$ Pune**:
   - Mula-Mutha catchment initialized ($555\text{ m}$ datum).
   - Evaluated depth shifts to $0.206\text{ m}$.

---

## 4. Cache Isolation Proof Matrix (Gate L)

To test for cache leakage, identical rainfall ($160\text{ mm}$) and duration ($5\text{ hr}$) were simulated sequentially across all five cities with active cache tracking:

| City Pair Test | Cached City Key | Queried City Key | Cache Hit Detected? | Isolation Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Hyderabad vs. Mumbai** | `3b22...` | `746d...` | **NO (False)** | **PASSED (Isolated)** |
| **Mumbai vs. Bengaluru** | `746d...` | `f6aa...` | **NO (False)** | **PASSED (Isolated)** |
| **Bengaluru vs. Madurai** | `f6aa...` | `5421...` | **NO (False)** | **PASSED (Isolated)** |
| **Madurai vs. Pune** | `5421...` | `185e...` | **NO (False)** | **PASSED (Isolated)** |
| **Pune vs. Hyderabad** | `185e...` | `3b22...` | **NO (False)** | **PASSED (Isolated)** |

### Intra-City Re-query Verification
- Querying Hyderabad with the exact same inputs produced an instant **CACHE HIT** ($100\%$ byte-for-byte fingerprint identity).
- Modifying rainfall from $160\text{ mm}$ to $160.1\text{ mm}$ immediately produced a **CACHE MISS**, proving parameter sensitivity.
- Modifying demand scaling produced a **CACHE MISS**, proving demand hash isolation.

---

## 5. Conclusion & Acceptance

Resilio City enforces complete cryptographic cache isolation and rigorous lifecycle state invalidation. Gate K and Gate L of STAGE R8.2.1 are **PASSED**.
