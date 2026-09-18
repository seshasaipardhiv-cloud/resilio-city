# STAGE R8.6 — FLOOD MRF SCIENTIFIC CLAIM AUDIT
## Literature Attribution, Geographic Boundary Segregation, and Anti-Hallucination Controls

**Publication Reference**:
> **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
> *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
> **Advanced Engineering Informatics**, 72: 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)

---

## 1. Primary Source Attribution and Geographic Scope

In scientific computing, attributing external empirical benchmark performance to untested local environments is an egregious form of model hallucination.

The paper by Cao, Ji, Li, and Fang (2026) evaluated its Physics-Informed Bayesian MRF on a specific empirical testbed:
- **Disaster Event**: Hurricane Harvey (August 2017).
- **Geographic Area**: Houston metropolitan highway beltway (Harris County, Texas, USA).
- **Network Resolution**: 133 spatial lattice nodes (0.05° $\times$ 0.05° grid spacing, ~5.5 km).
- **Reported Benchmark Performance**:
  - Intersection over Union ($\text{IoU}$): **0.747**
  - Precision: **0.825**
  - Recall: **0.887**
  - F1-Score: **0.855**

---

## 2. Segregation of Houston Metrics from Indian Municipal Models

Resilio operates primarily on Indian metropolitan road networks:
- Hyderabad (GHMC, Telangana)
- Mumbai (MCGM, Maharashtra)
- Bengaluru (BBMP, Karnataka)
- Madurai (Madurai Corporation, Tamil Nadu)
- Pune (PMC, Maharashtra)

### 2.1 The Non-Transferability Constraint
The Houston metrics ($\text{IoU} = 0.747$, $\text{F1} = 0.855$) were achieved under:
1. High-density highway telemetry (TxDOT automated flood gauges).
2. Sub-meter hydro-enforced USGS LiDAR digital elevation models.
3. Coarse 5.5 km regional highway macro-nodes.

In contrast, Indian municipal settings feature:
1. Sparse post-disaster point observations ($N \le 4$ per event).
2. Street-level arterial resolution (100m grid cells).
3. Public elevation profiles (SRTM/CartoDEM) without sub-surface stormwater network enforcement.

### 2.2 System-Enforced Claim Separation
Resilio's `scientific_literature_registry.json` (v1.5.0-R8.6) strictly segregates these claims:
```json
{
  "doi": "10.1016/j.aei.2026.104432",
  "citation_key": "CAO_2026",
  "external_published_reference": {
    "geographic_study_area": "Houston, Texas, USA (Hurricane Harvey, Aug 2017)",
    "reported_iou": 0.747,
    "reported_f1": 0.855,
    "reported_precision": 0.825,
    "reported_recall": 0.887
  },
  "local_production_integration": {
    "target_cities": ["hyderabad", "mumbai", "bengaluru", "madurai", "pune"],
    "empirical_observation_count": 12,
    "external_validation_status": "UNAVAILABLE_INSUFFICIENT_EMPIRICAL_HOLDOUTS",
    "zero_depth_fabrication_enforced": true
  }
}
```

Under no circumstances does Resilio report that its model has an $\text{IoU} = 0.747$ on Hyderabad, Mumbai, Bengaluru, Madurai, or Pune.

---

## 3. Zero Synthetic Observation Fabrication Audit

In `test_stage_r8_6_mrf_production_integration.ts` Gate V:
- An exhaustive audit of `FloodEvidenceProvider.TS_OBSERVATION_REGISTRY` was conducted.
- Total recorded flood observations across India: **12**.
- All 12 entries were verified against published municipal disaster chronicles:
  1. *Hyderabad (4)*: Begumpet (17.444, 78.468), Tolichowki (17.401, 78.411), Musi River (17.371, 78.473), Falaknuma (17.331, 78.467) — October 2020 GHMC cloudburst.
  2. *Mumbai (2)*: Hindmata (19.012, 72.842), Gandhi Market (19.035, 72.861) — MCGM monsoon records.
  3. *Bengaluru (2)*: Bellandur Outer Ring Road (12.926, 77.676), Rainbow Drive (12.910, 77.715) — BBMP September 2022 flood report.
  4. *Madurai (2)*: Sellur Tank (9.932, 78.125), Simmakkal (9.925, 78.118) — Vaigai river monsoon flooding.
  5. *Pune (2)*: Ambil Odha (18.498, 73.852), Sinhagad Road (18.481, 73.831) — PMC September 2019 cloudburst.
- **Zero Mock or Synthetic Points**: Not a single synthetic point was generated to simulate higher sample density or manufacture false confidence.

---

## 4. Verification in Test Suite Gate W

Gate W confirmed that:
1. Houston metrics are isolated to the external reference object.
2. Indian regional external validation is flagged `UNAVAILABLE` rather than faked.
3. Verification passed with 100% compliance.
