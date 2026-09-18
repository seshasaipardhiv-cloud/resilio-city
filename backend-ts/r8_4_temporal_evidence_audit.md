# STAGE R8.4 — TEMPORAL FLOOD EVIDENCE AUDIT & LIFECYCLE PROVENANCE
## Verification of Event Timestamping & De-mythologizing Synthetic Hydrograph Curves

**Resilio City Resilience Engine — Stage R8.4**  
**Audit Standard**: Empirical Time-Series Telemetry & Hydrograph Provenance  
**Status**: 100% Verified

---

## 1. The Temporal Evidence Landscape in Indian Cities

Forensic examination of available open and municipal flood records across Indian cities indicates:
1. **River Gauges (CWC)**: Report river stage once per 1 to 3 hours at major bridges, but are outside intra-city street networks.
2. **Municipal Inspection Surveys (GHMC, BMC, GCC)**: Record high-water marks or post-disaster flood inundation snapshots typically once per shift (e.g. `2020-10-14T08:00:00Z`).
3. **Citizen Grievance Logs**: Record time of incident filing, reflecting human reporting latency rather than physical flood peak.

### The Scientific Gap
Continuous, 15-minute resolution flood depth telemetry does NOT exist across urban street networks in Hyderabad, Mumbai, Bengaluru, Madurai, or Pune.

---

## 2. Classification of Synthetic Lifecycle Scaling

Stage R8.3 introduced five temporal phases:
- `PRE_EVENT`: Depth factor $= 0.0$
- `RISING`: Depth factor $= 0.45$
- `PEAK`: Depth factor $= 1.00$
- `RECESSION`: Depth factor $= 0.30$
- `POST_EVENT`: Depth factor $= 0.0$

### Mandatory Labeling Enforced in Stage R8.4 (Gate I)
The system **CANNOT** represent this curve as an "observed hydrograph." Every depth extraction during non-peak phases is strictly annotated with:
```typescript
temporal_status: 'MODELED_SCENARIO_INTERPOLATION'
```

When an observation is retrieved directly from field records, it is annotated as:
```typescript
temporal_status: 'POINT_IN_TIME_OBSERVATION'
```

---

## 3. Propagation to Liu et al. (2026) LTM Dynamic Engine

Liu's Dynamic Link Transmission Model requires temporal inputs $t_0 \to t_1 \to t_2 \to t_3$. The provenance flags ensure that:
1. Liu receives time-varying depths for dynamic traffic simulation.
2. The model explicitly records that within-event temporal dynamics are **scenario-interpolated**, avoiding scientific overclaims.

**Conclusion**: Temporal evidence is honestly documented as point-in-time peak observations with modeled scenario lifecycle scaling.
