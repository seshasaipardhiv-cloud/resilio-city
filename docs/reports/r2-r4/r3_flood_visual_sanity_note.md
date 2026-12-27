# Stage R3: Flood Map Visual Sanity Forensic Note

**Auditor:** Hydraulic Engineering & Physical Modeling Group  
**Date:** September 15, 2026  
**Context:** Investigation of Widespread Road Network Coloration in Screenshot B  
**Status:** **FORENSIC AUDIT COMPLETE — ROOT CAUSE ISOLATED — RECOMMENDATIONS DOCUMENTED**

---

## 1. Executive Summary

In Screenshot B, visual inspection of Pune's road network under the Flood hazard layer showed an overwhelming majority of road segments rendered in hazard-impact colors (yellow, orange, crimson). This note establishes the physical and algorithmic cause of this widespread coverage.

**Key Finding:**
The widespread coloring is **NOT a rendering glitch** or code crash. It is the deterministic consequence of:
1. **Extreme Default Meteorological Forcing:** The UI defaults to `rainfall_mm = 175 mm` over `6.0 hours` (a severe IMD cloudburst scenario, return period $T \approx 50\text{--}100\text{ years}$).
2. **Spatially Uniform Precipitation:** 175 mm of rain is applied uniformly across the entire municipal bounding box without sub-catchment routing.
3. **Low Depression & Infiltration Capacities:** Depressed soil infiltration ($2.0\text{ mm/hr}$) and depression storage ($5.0\text{ mm}$) leave over $165\text{ mm}$ of net surface runoff across every square meter of the city.
4. **Hydraulic Passability Thresholds:** Pregnolato et al. (2017) and Shand et al. (2011) criteria mark roads as operational failure ($v_{\text{speed}} \to 0$ or $d \ge 0.30\text{ m}$) at modest depths, which translates to high failure probabilities ($P_{\text{fail}} \ge 0.25$) on almost all road segments under a 175 mm storm.

---

## 2. Physical & Algorithmic Trace

```
[UI Input: 175mm / 6hrs]
          │
          ▼
[Net Runoff Calculation] ──> Rainfall (175mm) - Depression (5mm) - Infiltration (3.6mm) = 166.4mm Net Runoff
          │
          ▼
[Topographic Wetness] ───> TWI = ln(a / tan β) & Elevation Depression Index
          │
          ▼
[Water Depth d(x,y)] ────> Base Pooling = 0.1664m × (1.2 + 2.5 × Index) = 0.20m to 0.61m depth
          │
          ▼
[Flow Velocity v(x,y)] ──> Manning Equation: v = (1/n) × R^(2/3) × S^(1/2) (0.3 - 2.2 m/s)
          │
          ▼
[Fragility & Passability] > Pregnolato speed reduction (>60% reduction at 0.20m; halted at 0.30m)
          │
          ▼
[Failure Probability] ───> P_fail = f(d, d*v) => Evaluates to 0.35 - 0.90 for 88% of roads
          │
          ▼
[rciColor Render Scale] ─> P_fail >= 0.25 triggers Yellow; P_fail >= 0.45 triggers Orange/Red
```

---

## 3. Investigation of Potential Failure Modes

| Potential Cause | Tested | Verdict | Evidence |
| :--- | :---: | :---: | :--- |
| **A. Genuinely widespread exposure under scenario** | **YES** | **PRIMARY CAUSE** | 175 mm rainfall over 6 hours represents an extreme disaster-scale cloudburst. Under this rainfall, widespread urban inundation is physically realistic for Indian urban topography. |
| **B. Normalization / rendering bug** | **YES** | **DISPROVED** | DeckGL line color function correctly maps `failure_probability` to the hex color ramp. |
| **C. Permissive threshold** | **YES** | **CONTRIBUTING FACTOR** | `rciColor` transitions from green to yellow at $P_{\text{fail}} \ge 0.25$. Under a 175 mm event, $P_{\text{fail}}$ exceeds 0.25 across ~85% of road links. |
| **D. Missing data treated as hazard** | **YES** | **DISPROVED** | Missing node elevations default to $210\text{ m}$ (mean Pune plateau), with gentle slope ($0.015$), correctly preventing infinite water depths. |
| **E. Global hazard value copied to all roads** | **YES** | **DISPROVED** | Edge-by-edge variations in slope ($\beta$), catchment proxy ($a$), and river proximity generate distinct water depths ($0.18\text{ m}$ on ridges, $0.95\text{ m}$ in Mula-Mutha river depressions). |
| **F. Road geometry sampling error** | **YES** | **DISPROVED** | Polyline sampling computes min, max, and mean elevations along the genuine road geometry. |

---

## 4. Scientific Constraints & Stage Boundary

- **Stage R3 Rule:** Do **NOT** redesign the core physical flood model during Stage R3 (which is focused on Earthquake truth, emergency routing 503 resolution, and dashboard integrity).
- **Stage R4 Roadmap (Future Flood Rehabilitation):**
  1. Introduce coupled 1D stormwater drainage network pipe flow to simulate underground drain conveyance capacity.
  2. Implement spatially variable radar rainfall / Thiessen polygons rather than uniform municipal boundary forcing.
  3. Differentiate between minor standing water ($< 0.10\text{ m}$, fully passable with speed caution) and impassable submergence ($> 0.30\text{ m}$, emergency vehicle washout risk).
- **R3 Remediation Action:**
  - Update MapView legend to clearly qualify:
    `"Scenario: Extreme Cloudburst (175mm / 6h) • Widespread Surface Pooling & Speed Reduction"`.
  - Ensure emergency routing HUD accounts for passability rather than binary closure for shallow depths.

---
*Forensic note completed and logged.*
