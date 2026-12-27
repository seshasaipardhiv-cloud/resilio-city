# STAGE R8.1 — LEGACY FLOOD MECHANISM DECOMMISSIONING REPORT
## Formal Demotion of Topographic Wetness Index & Simplified Runoff Proxies

**Resilio City Resilience Engine — Stage R8.1**  
**Action**: Formal Deprecation & Downgrade to `LEGACY_AUXILIARY / DATA_UNAVAILABLE_FALLBACK`  
**Audited Artifacts**:
- `backend-ts/engine/models/universal_flood_model.ts`
- `backend-ts/scientific_literature_registry.json`
- `backend-ts/hazard_model_traceability_matrix.json`

---

## 1. Executive Summary of Decommissioning

In Stage R8.1, Resilio City completed a forensic audit and reconstruction of its flood modeling pipeline. The legacy flood mechanism relied on:
1. **Topographic Wetness Index (TWI) Proxy** ($\ln(a / \tan\beta)$, Beven & Kirkby, 1979).
2. **Simplified Infiltration & Depression Storage Balances** (Chow, 1988).
3. **Static Empirical Velocity Degradation** (Pregnolato et al., 2017 applied without queue propagation).

**Effective Stage R8.1, these formulations have been formally decommissioned from the primary flood resilience pipeline.**

They have been replaced by:
- **`FloodDepthProvider`**: A 4-tier spatial hierarchy prioritizing authoritative SAR flood rasters, 2D hydrodynamic model outputs, and municipal flood logs.
- **Liu et al. (2026)**: A 17-equation Dynamic Traffic Assignment (DTA) and Link Transmission Model (LTM) integrating rainfall visibility loss, inundation speed reduction, traffic signal failures, and upstream queue spillover.
- **Wu et al. (2026)**: A dynamic global network efficiency and scenario-dependent marginal restoration priority engine.

---

## 2. Scientific Justification for Legacy Demotion

### 2.1 The Topographic Wetness Index (TWI) Invalidation for Urban Roads
The Topographic Wetness Index, defined as:
$$\text{TWI} = \ln\left(\frac{\alpha}{\tan\beta}\right)$$
was formulated by Beven and Kirkby (1979) for natural, undisturbed rural catchments where subsurface flow follows surface topography.

Forensic examination revealed three fatal flaws when TWI is applied to modern urban transportation networks:
1. **Engineered Stormwater Infrastructure**: Modern urban roadways feature subterranean storm sewer networks, drainage culverts, roadside gutters, and pump stations. Water flow does not follow natural hillslope hydraulic gradients; flat urban highways with high natural TWI often possess high-capacity storm drains that prevent inundation.
2. **Roadbed Elevation & Geometric Profiling**: Elevated expressways, flyovers, and embankments possess near-zero slope ($\tan\beta \to 0$), producing artificially infinite TWI values even though the elevated bridge deck is completely immune to surface ponding.
3. **Building Canyon Blocking**: Urban street networks redirect surface runoff along street canyons regardless of underlying topographic slope.

### 2.2 Simplified Infiltration Formula Invalidation
The simplified infiltration formula ($f_{\text{inf}} \times t$) derived from Chow (1988) assumed uniform natural soil infiltration. Modern urban arterial corridors feature $85\%\text{--}98\%$ impervious surface coverage (asphalt, concrete, curbs). Applying rural infiltration rates led to an underestimation of peak runoff in dense urban cores and an overestimation in peri-urban zones.

---

## 3. Scientific Literature Registry Modifications

The `backend-ts/scientific_literature_registry.json` has been updated to schema version `1.3.0-R8.1`. The classification changes are documented below:

| Literature Key | Citation | Pre-R8.1 Status | R8.1 Decommissioned Status | Rationale |
|---|---|---|---|---|
| `LIU_2026` | Liu, Y. et al. (2026) IJDRR 134, 106024 | *Not present* | **DIRECT (Primary)** | Primary flood transport resilience and dynamic traffic assignment mechanism (Equations 1–17). |
| `WU_2026` | Wu, M. et al. (2026) RESS 274, 112459 | *Not present* | **DIRECT (Primary)** | Primary network connectivity, efficiency loss $E(G)$, and marginal restoration priority $\Delta E_r$. |
| `PREGNOLATO_2017` | Pregnolato, M. et al. (2017) Transp. Res. D 53 | DIRECT (Primary) | **ADAPTED / SUBCOMPONENT** | Retained strictly as the depth-speed subcomponent embedded within Liu et al. Eq (2). |
| `SHAND_2011` | Shand, T. et al. (2011) ARR Project 10 | ADAPTED (Primary) | **SECONDARY / CONDITIONAL** | Retained strictly as a hydrodynamic vehicle stability ($d \times v$) cross-check for high-velocity washouts. |
| `BEVEN_KIRKBY_1979` | Beven, K. & Kirkby, M. (1979) Hydrol. Sci. Bull. | DIRECT (Primary) | **PROXY / LEGACY_AUXILIARY** | Demoted. Replaced by `FloodDepthProvider` and Liu/Wu 2026 frameworks. |

---

## 4. Operational Invariant: Zero Primary Dependence on Legacy Proxies

To guarantee scientific honesty and prevent legacy proxies from contaminating primary simulations:

1. **Provider Isolation**: If authoritative spatial inundation layers exist, `FloodDepthProvider` completely bypasses TWI calculation.
2. **Explicit Provenance Tagging**: When no spatial layers or hydraulic model outputs are available and the engine falls back to legacy runoff approximations, the output is explicitly tagged:
   ```json
   {
     "source_type": "MODELLED_PROXY",
     "source": "Hydrological proxy (No authoritative spatial raster/polygon available)",
     "availability_status": "PROXY"
   }
   ```
3. **No False Validation Claims**: The engine never reports a simulation as "empirically validated" when operating in fallback proxy mode.
