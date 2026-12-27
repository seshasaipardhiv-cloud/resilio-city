# STAGE R8.1 — FLOOD DATA AVAILABILITY & ZERO-FABRICATION CONTRACTS
## Provider Architecture, Provenance Hierarchies, and Boundary Conditions

**Resilio City Resilience Engine — Stage R8.1**  
**Core Invariant**: Zero Fabrication of Unobserved Data  
**Primary Providers**:
- `FloodDepthProvider` (`backend-ts/engine/models/flood_depth_provider.ts`)
- `SignalExposureProvider` (`backend-ts/engine/models/signal_exposure_provider.ts`)
- `TrafficDemandProvider` (`backend-ts/engine/models/traffic_demand_provider.ts`)

---

## 1. The Zero-Fabrication Scientific Rule

In real-world disaster risk reduction, simulations that invent synthetic flood levels, fabricate missing traffic signal locations, or fabricate imaginary OD trip counts create false confidence and dangerous life-safety risks.

Resilio City enforces a strict architectural rule:
> **If empirical observation, authoritative raster data, or calibrated municipal inputs do not exist for a location, the engine MUST explicitly return an `UNAVAILABLE` status flag. It must NEVER invent synthetic numbers and label them "observed" or "validated".**

Every output metric carries a documented provenance tag indicating whether it represents:
- `OBSERVED`: Directly measured ground truth (e.g. sensor depth, official municipal high-water mark).
- `AUTHORITATIVE`: Calibrated official data products (e.g. CWC inundation boundary, Sentinel-1 SAR flood raster).
- `MODELLED`: Physics-based hydrodynamic or LTM simulation outputs.
- `ESTIMATED`: Standard engineering approximations where primary data is absent.
- `PROXY`: Statistical heuristics (e.g. TWI, SCS-CN infiltration balances).
- `UNAVAILABLE`: Explicit declaration that input data is absent.

---

## 2. Four-Tier Spatial Flood Depth Hierarchy

The `FloodDepthProvider` implements a strict four-tier hierarchy for determining road inundation water depths:

```
┌─────────────────────────────────────────────────────────────┐
│ Tier 1: AUTHORITATIVE_RASTER / POLYGON                      │
│ - Sentinel-1 SAR flood extent rasters                       │
│ - CWC / NDMA official inundation boundary polygons          │
│ - Municipal GIS disaster flood extent maps                  │
└──────────────────────────────┬──────────────────────────────┘
                               │ (fallback if absent)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Tier 2: HYDRAULIC_MODEL_OUTPUT                              │
│ - Calibrated 2D hydrodynamic simulations (HEC-RAS 2D)       │
│ - InfoWorks ICM stormwater hydraulic model outputs          │
└──────────────────────────────┬──────────────────────────────┘
                               │ (fallback if absent)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Tier 3: VALIDATED_CITY_DATASET                              │
│ - Official municipal waterlogging registers                 │
│   (e.g., GHMC Hyderabad 2020, BMC Mumbai monsoon logs)      │
│ - PWD road-level flood inspection registers                 │
└──────────────────────────────┬──────────────────────────────┘
                               │ (fallback if absent)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ Tier 4: MODELLED_PROXY (Explicitly Tagged)                  │
│ - Hydrological mass-balance runoff proxy                    │
│ - Topographic Wetness Index (TWI) relative wetness proxy    │
│ - CANNOT be claimed as empirical observation                │
└─────────────────────────────────────────────────────────────┘
```

If no spatial evidence exists across all tiers, the provider returns:
```typescript
{
  road_id: "road_xyz",
  water_depth_m: 0.0,
  source_type: "UNAVAILABLE",
  source: "FLOOD_DEPTH_UNAVAILABLE",
  availability_status: "UNAVAILABLE"
}
```

---

## 3. DSM/DTM Relative Road Elevation Adjustment

Satellite-derived inundation rasters often record the flood surface elevation relative to the Digital Surface Model (DSM, including building rooftops and tree canopies) or the Digital Terrain Model (DTM, bare earth). 

However, road corridors frequently occupy embankments, bridges, or depressed underpasses relative to the surrounding terrain. When high-resolution DSM and DTM elevation pairs are available, the `FloodDepthProvider` adjusts the effective water depth $h_{\text{adj}}$ acting on the roadway:

$$h_{\text{adj}} = \max\left(0,\, h_{\text{sample}} - \left(h_{\text{DSM}} - h_{\text{DTM}}\right)\right)$$

- **Elevated Roadbeds & Bridges**: $h_{\text{DSM}} > h_{\text{DTM}} \implies$ Water depth on the elevated road surface is reduced relative to the surrounding floodplain.
- **Underpasses & Depressed Arterials**: $h_{\text{DSM}} < h_{\text{DTM}} \implies$ Water pools to deeper levels than the surrounding ground plane.
- **Default (No DSM/DTM available)**: $h_{\text{adj}} = h_{\text{sample}}$, and the record is tagged `dsm_dtm_adjusted: false`.

---

## 4. Signal Exposure Provider: Infrastructure Interdependencies

Liu et al. (2026) demonstrated that traffic signal failure accounts for a substantial fraction of storm-induced travel delays. The `SignalExposureProvider` models the flood vulnerability of traffic signals and electrical power substations:

### 4.1 Dependency Rule (Liu Eq 3)
- An intersection signal suffers failure when water depth at its coordinates exceeds $0.15\text{ m}$ ($15\text{ cm}$), or when its supplying electrical substation is flooded.
- Roads intersecting a failed signal experience an operating speed cap:
  $$v_{\text{signal}} = 0.50 \times v_0$$

### 4.2 Zero-Fabrication Contract
Where GIS layers for traffic signals or electrical feeder grids are missing from city open data:
```typescript
{
  source_status: "SIGNAL_DEPENDENCY_UNAVAILABLE",
  failure_state: false
}
```
The engine DOES NOT invent random signal failures.

---

## 5. Traffic Demand Provider: OD Matrices & Background Flows

The Link Transmission Model requires background traffic volumes and Origin-Destination (OD) demands to compute cumulative delay curves $N_{\text{up}}(t)$ and $N_{\text{down}}(t)$.

The `TrafficDemandProvider` defines four provenance states:
1. **`OBSERVED`**: Automated Traffic Counter (ATC), loop detector, or toll plaza hourly vehicle counts.
2. **`IMPUTED_FROM_DATA`**: Derived from municipal comprehensive mobility plans (CMP) or cellular signaling OD matrices.
3. **`ESTIMATED`**: Highway Capacity Manual (HCM) road-class design capacity approximations.
4. **`UNAVAILABLE`**: Explicit flag when no traffic counts or OD matrices exist for the city.

When demand status is `UNAVAILABLE`, the engine reports:
- Link speed degradation factor ($v_{a,\theta}(t) / v_0$) and capacity degradation factor ($c_{a,\theta}(t) / c_0$).
- Topological connectivity loss ($C_{\text{loss}}$) via Wu et al. (2026).
- Explicit notice that absolute vehicle-hours of delay cannot be empirically asserted without demand data.
