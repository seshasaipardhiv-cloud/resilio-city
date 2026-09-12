# Road Condition Engineering Basis — Resilio City (Stage 8A)

**Version**: 1.0.0-stage8a  
**Standard References**: IRC:37-2018, AASHTO MEPDG, CRRI RDD2022/RDD2020, IS:1489, MoRTH Specifications

---

## 1. Distress Classification Terminology

All pavement distress types used in Resilio follow established classifications from the **CRRI India Road Damage Dataset (RDD2022)** and **IRC:37-2018 Pavement Design Guidelines**.

| Code | Distress Type | Description |
|---|---|---|
| `POTHOLE` | Pothole | Bowl-shaped hole from localized surface failure. Defined by count, area (m²), and depth (mm). |
| `FATIGUE_CRACKING` | Alligator / Fatigue Cracking | Interconnected cracks from repeated tensile loading at bottom of asphalt layer. RDD class: D20. |
| `LONGITUDINAL_CRACKING` | Longitudinal Cracking | Cracks parallel to road centerline from load or joint failure. RDD class: D00. |
| `TRANSVERSE_CRACKING` | Transverse / Lateral Cracking | Cracks perpendicular to centerline from thermal stress or shrinkage. RDD class: D10. |
| `RUTTING` | Rutting | Permanent longitudinal channel in wheel path from plastic deformation. |
| `SHOVING` | Shoving | Localized plastic deformation in direction of traffic from inadequate stability. |
| `RAVELING` | Raveling | Progressive disintegration of aggregate from binder failure. |
| `BLEEDING` | Bleeding | Free asphalt binder migrating to surface, causing slippery surface. |
| `PATCH_DETERIORATION` | Patch Deterioration | Failure of a previously repaired area. |
| `WATER_BLEEDING` | Water Bleeding / Pumping | Water ejected at cracks under load, indicating saturated base/subgrade. |

---

## 2. Pothole Formation Mechanism

Pothole formation is a multi-stage distress mechanism. Resilio represents this as a causal chain where each stage must be evidenced or declared as ENGINEERING_INFERENCE:

```
STAGE 1: SURFACE CRACKING / DEFECTS
         ↓ (fatigue cracking, raveling, or surface failure — observable)
STAGE 2: WATER INFILTRATION
         ↓ (precipitation + drainage failure — context-dependent inference)
STAGE 3: BASE / SUBBASE SUPPORT LOSS
         ↓ (saturation of granular base → loss of bearing capacity)
STAGE 4: REPEATED TRAFFIC LOADING
         ↓ (wheel loads on unsupported surface → progressive failure)
STAGE 5: LOCALIZED SURFACE FAILURE (POTHOLE)
         ↓ (bowl-shaped opening — directly observable)
```

**Scientific constraint**: Resilio does NOT claim a road has potholes unless at least one observation (complaint, image detection, or field survey) provides direct evidence. The mechanism chain above is used ONLY to understand severity, not to fabricate pothole presence.

### Pothole Severity Classification (IRC:37-2018 / CRRI RDD2022)

| Severity | Area | Count | Depth |
|---|---|---|---|
| LOW | < 0.1 m² | 1 | < 25 mm |
| MODERATE | 0.1 – 0.5 m² | 2 – 4 | 25 – 75 mm |
| HIGH | > 0.5 m² | ≥ 5 | > 75 mm |

**Note**: `maximum_depth_mm` is marked UNKNOWN unless a field measurement source provides the value. Image detection (CNN) provides bounding-box estimates only — NOT equivalent to field-measured depth.

---

## 3. Rutting Mechanism

Rutting is permanent deformation in the asphalt wheel track. Resilio models this through:

```
INPUTS (where available):
  - traffic_loading (AADT, ESAL — if OBSERVED_TRAFFIC; else UNAVAILABLE)
  - pavement_temperature (°C — from ERA5/IMD if city climate data available)
  - asphalt_material_response (viscosity grade — VG30/VG40 assumed for Indian roads per MoRTH)
  - base/subbase_support (CBR — UNKNOWN if no field data)
  - moisture_condition (drainage adequacy — inferred from waterlogging observations)

OUTPUTS:
  - rutting_depth_mm (predicted, labeled MODELLED_DAMAGE)
  - OR rutting severity (LOW/MODERATE/SEVERE, from observation, labeled OBSERVED_DAMAGE)
```

**Scientific constraint**: If traffic data is unavailable, `TRAFFIC_DATA = UNAVAILABLE` is explicitly recorded. Network criticality estimates from graph centrality are labeled `ESTIMATED_NETWORK_CRITICALITY`, NOT traffic volume.

---

## 4. Fatigue Cracking Mechanism

```
REPEATED TENSILE LOADING (horizontal stress at bottom of asphalt layer)
        ↓
MICRO-CRACK INITIATION (after N load applications exceeding tensile fatigue limit)
        ↓
CRACK PROPAGATION (upward through layer under cyclic loading)
        ↓
ALLIGATOR CRACKING PATTERN (FATIGUE_CRACKING / D20)
```

Resilio uses detection class D20 (from RDD2022 labeling) to identify alligator cracking in image-derived condition data.

---

## 5. Water-Related Damage

Water infiltration contributes to multiple distress types:

```
DRAINAGE FAILURE / SURFACE CRACKS
        ↓
WATER INFILTRATION INTO BASE LAYER
        ↓
BASE SATURATION → REDUCED BEARING CAPACITY
        ↓
SUBGRADE SOFTENING (CBR reduction)
        ↓ leads to both:
        ├─ RUTTING (under traffic loading)
        └─ POTHOLE FORMATION (surface failure)
```

Waterlogging severity in Resilio:
- `NONE`: No standing water observed
- `PUDDLING`: Shallow puddles (< 50mm depth)
- `DEEP_STAGNATION`: Standing water > 50mm, inundation risk

---

## 6. Evidence Type Separation

Every distress metric in Resilio is labeled with an **evidence type**:

| Evidence Type | Definition |
|---|---|
| `OBSERVED_DAMAGE` | Directly measured or field-confirmed (complaint, OSM survey, PMGSY IRI) |
| `ENGINEERING_INFERENCE` | Derived from adjacent observations using engineering rationale |
| `MODELLED_DAMAGE` | Output of mechanistic-empirical deterioration model |
| `SCENARIO_DAMAGE` | Disaster scenario simulation output (flood, earthquake, etc.) |

**Rule**: `CNN_CONFIDENCE ≠ ENGINEERING_CONDITION`. A CNN detection confidence of 0.91 means the model believes a pothole is present in the image — it does NOT measure pothole depth, area, or severity in engineering terms.

---

## 7. Pavement Layer Model (Cross-Section)

Standard Indian flexible pavement section (IRC:37-2018):

```
┌──────────────────────────────────────────┐
│  SURFACE COURSE (Bituminous Concrete)    │  Typical: 40–75 mm
├──────────────────────────────────────────┤
│  BASE COURSE (Dense Bituminous Macadam)  │  Typical: 75–125 mm
├──────────────────────────────────────────┤
│  SUBBASE (Granular / WMM)                │  Typical: 150–250 mm
├──────────────────────────────────────────┤
│  SUBGRADE (Compacted Earth / Soil)       │  Semi-infinite (CBR critical)
└──────────────────────────────────────────┘
```

**Data availability declaration**:
- Layer thickness: `KNOWN` only when PMGSY IRI survey or PWD design records are available
- Material: `PARTIAL` for roads with OSM `surface` tag; `UNKNOWN` otherwise
- Moisture/temperature: `PARTIAL` if climate inference is available

**Rule**: Resilio does NOT draw a visually precise layer thickness when the actual thickness is unknown. The cross-section will show `UNKNOWN` with a uniform placeholder band.

---

## 8. Combined Road Condition Score (RCI)

The **Road Condition Index (RCI)** used in Resilio is computed from observed distress:

```
RCI_base = condition_score (0–100, from observation source)
         OR UNKNOWN if no observation

Adjustments applied ONLY when observations exist:
  - Pothole deduction: −8 per pothole, −5 per m² area
  - Cracking: SEVERE −25, MODERATE −12, LOW −5
  - Rutting: SEVERE −20, MODERATE −10, LOW −4
  - Waterlogging: DEEP_STAGNATION −10, PUDDLING −5

Final: clamped to [0, 100]
```

**Rule**: UNKNOWN roads do NOT receive a computed RCI. `condition_score = undefined` is the correct output.

---

## 9. Repair Priority Mechanism

For each road corridor, repair priority is determined by:

```
priority_score =
  W1 × (100 − RCI)           [physical condition urgency]
  + W2 × disaster_risk_score  [disaster vulnerability]
  + W3 × network_criticality  [network centrality / emergency importance]
  − W4 × repair_cost_factor   [cost-efficiency penalty]

where: W1=0.35, W2=0.30, W3=0.25, W4=0.10
```

Every ranked road displays `why_ranked` — a human-readable string citing which factor drove the ranking.

---

## 10. Disaster-Specific Damage Separation

Road damage layers are kept independent:

```
CURRENT_ROAD_CONDITION   (pre-disaster physical state from observations)
        ≠
DISASTER_DAMAGE          (scenario simulation output)
```

A pothole observed before a flood is NOT attributed to the flood unless causal evidence is explicitly available. The two layers are overlaid in the UI but never merged into a single score without explicit provenance labeling.
