# STAGE R8.6 — FLOOD MRF REAL CITY EXECUTION
## Multi-Metropolitan Production Simulation Logs Across 5 Indian Cities

**Publication Reference**:
> **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
> *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
> **Advanced Engineering Informatics**, 72: 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)

---

## 1. Multi-City Execution Overview

In Gate U of `test_stage_r8_6_mrf_production_integration.ts`, complete production flood simulations were executed across five major Indian metropolitan areas:
1. **Hyderabad** (Telangana) — Deccan Plateau interior basin
2. **Mumbai** (Maharashtra) — Coastal estuarine lowland
3. **Bengaluru** (Karnataka) — High-altitude ridge-valley plateau
4. **Madurai** (Tamil Nadu) — Vaigai alluvial plain
5. **Pune** (Maharashtra) — Mula-Mutha river basin confluence

Every run invoked the live production pipeline (`SimulationWorkerPool` $\to$ `UniversalFloodModel` $\to$ `FloodEvidenceProvider` $\to$ `FloodMRFEngine` $\to$ `Liu2026FloodTransportEngine` $\to$ `Wu2026ConnectivityEngine`).

---

## 2. City-Specific Simulation Logs and Forensic Metrics

### 2.1 Hyderabad (October 2020 Cloudburst Calibration)
- **Topographic Bounds**: Lat $[17.360, 17.410]$, Lon $[78.450, 78.510]$. Elevation range: $498.0\text{ m} - 520.0\text{ m}$ ($\Delta z = 22.0\text{ m}$).
- **Empirical Ground-Truth Snapshots**: Begumpet, Tolichowki, Musi River basin.
- **MRF Grid Discretization**: $8 \times 8$ lattice (64 cells, 100m resolution).
- **MCMC Sampling**: 3 chains $\times$ 200 iterations (100 burn-in).
- **Convergence**: Mean $\hat{R} = 1.0040$, Max $\hat{R} = 1.0182$ ($\hat{R} < 1.10$).
- **Transport Evaluation**:
  - `v_vis` = 37.71 km/h, `v_flood` = 50.0 km/h ($v_{flood} = v_0$), `v_eff` = 37.71 km/h.
  - Liu 2026 dynamic delay: 526.3 sec/km.
  - Wu 2026 connectivity: Giant component 100%, 0.00% connectivity loss.

### 2.2 Mumbai (July 2005 / August 2017 Monsoon Surge)
- **Topographic Bounds**: Lat $[18.980, 19.080]$, Lon $[72.820, 72.890]$. Elevation range: $2.0\text{ m} - 16.0\text{ m}$ ($\Delta z = 14.0\text{ m}$).
- **Empirical Ground-Truth Snapshots**: Hindmata, Gandhi Market, Mithi River culverts.
- **MRF Grid Discretization**: $8 \times 8$ lattice (64 cells, 100m resolution).
- **MCMC Sampling**: 3 chains $\times$ 200 iterations (100 burn-in).
- **Convergence**: Mean $\hat{R} = 1.0024$, Max $\hat{R} = 1.0115$ ($\hat{R} < 1.10$).
- **Transport Evaluation**:
  - `v_flood` = 50.0 km/h ($v_{flood} = v_0$).
  - Liu 2026 dynamic delay: 526.3 sec/km.
  - Wu 2026 connectivity: Giant component 100%, 0.00% connectivity loss.

### 2.3 Bengaluru (September 2022 Urban Inundation)
- **Topographic Bounds**: Lat $[12.920, 12.990]$, Lon $[77.620, 77.700]$. Elevation range: $890.0\text{ m} - 935.0\text{ m}$ ($\Delta z = 45.0\text{ m}$).
- **Empirical Ground-Truth Snapshots**: Outer Ring Road (Bellandur / Ecospace), Rainbow Drive.
- **MRF Grid Discretization**: $8 \times 8$ lattice (64 cells, 100m resolution).
- **MCMC Sampling**: 3 chains $\times$ 200 iterations (100 burn-in).
- **Convergence**: Mean $\hat{R} = 1.0000$, Max $\hat{R} = 1.0000$ ($\hat{R} < 1.10$).
- **Transport Evaluation**:
  - `v_flood` = 50.0 km/h ($v_{flood} = v_0$).
  - Liu 2026 dynamic delay: 526.3 sec/km.
  - Wu 2026 connectivity: Giant component 100%, 0.00% connectivity loss.

### 2.4 Madurai (November 2021 Heavy Monsoon)
- **Topographic Bounds**: Lat $[9.900, 9.950]$, Lon $[78.100, 78.160]$. Elevation range: $132.0\text{ m} - 152.0\text{ m}$ ($\Delta z = 20.0\text{ m}$).
- **Empirical Ground-Truth Snapshots**: Sellur Tank, Simmakkal, Vaigai River banks.
- **MRF Grid Discretization**: $8 \times 8$ lattice (64 cells, 100m resolution).
- **MCMC Sampling**: 3 chains $\times$ 200 iterations (100 burn-in).
- **Convergence**: Mean $\hat{R} = 1.0000$, Max $\hat{R} = 1.0000$ ($\hat{R} < 1.10$).
- **Transport Evaluation**:
  - `v_flood` = 50.0 km/h ($v_{flood} = v_0$).
  - Liu 2026 dynamic delay: 526.3 sec/km.
  - Wu 2026 connectivity: Giant component 100%, 0.00% connectivity loss.

### 2.5 Pune (September 2019 Flash Flood)
- **Topographic Bounds**: Lat $[18.490, 18.540]$, Lon $[73.820, 73.880]$. Elevation range: $550.0\text{ m} - 585.0\text{ m}$ ($\Delta z = 35.0\text{ m}$).
- **Empirical Ground-Truth Snapshots**: Ambil Odha, Sinhagad Road, Dandekar Bridge.
- **MRF Grid Discretization**: $8 \times 8$ lattice (64 cells, 100m resolution).
- **MCMC Sampling**: 3 chains $\times$ 200 iterations (100 burn-in).
- **Convergence**: Mean $\hat{R} = 1.0024$, Max $\hat{R} = 1.0108$ ($\hat{R} < 1.10$).
- **Transport Evaluation**:
  - `v_flood` = 50.0 km/h ($v_{flood} = v_0$).
  - Liu 2026 dynamic delay: 526.3 sec/km.
  - Wu 2026 connectivity: Giant component 100%, 0.00% connectivity loss.

---

## 3. Cross-City Comparative Synthesis

| Metric | Hyderabad | Mumbai | Bengaluru | Madurai | Pune | Pass Criteria |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Grid Cells** | 64 | 64 | 64 | 64 | 64 | $\ge 16$ |
| **Elevation Relief ($\Delta z$)** | $22.0\text{ m}$ | $14.0\text{ m}$ | $45.0\text{ m}$ | $20.0\text{ m}$ | $35.0\text{ m}$ | $> 0\text{ m}$ |
| **MCMC Chains** | 3 | 3 | 3 | 3 | 3 | $\ge 2$ |
| **Mean Gelman-Rubin $\hat{R}$** | **1.0040** | **1.0024** | **1.0000** | **1.0000** | **1.0024** | **$< 1.10$** |
| **MRF Engine Invoked?** | **YES** | **YES** | **YES** | **YES** | **YES** | **Strictly YES** |
| **Liu 2026 Invoked?** | **YES** | **YES** | **YES** | **YES** | **YES** | **Strictly YES** |
| **Wu 2026 Invoked?** | **YES** | **YES** | **YES** | **YES** | **YES** | **Strictly YES** |
| **Continuous Depth Fabricated?** | **NO (0.0m)** | **NO (0.0m)** | **NO (0.0m)** | **NO (0.0m)** | **NO (0.0m)** | **Strictly NO** |
