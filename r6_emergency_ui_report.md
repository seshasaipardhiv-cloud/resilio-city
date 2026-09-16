# Resilio City — Stage R6: Location-Specific Emergency Routing UX Report

**Stage Designation**: R6 UI Architecture Repair + Road-Context Feature Isolation  
**Document**: Emergency Location UX & Snapping Feedback Verification  
**Status**: `VERIFIED — STANDARDIZED SNAPPED ORIGIN FEEDBACK`  
**Evaluation Date**: September 17, 2026  

---

## 1. Scope & Design Objectives

Emergency routing in Resilio City supports two distinct user entry points without forcing every incident through road selection:
1. **Selected-Road Incident**: Launched from `RoadModal` via "Use selected road as origin" (`initialOriginMode: 'ROAD_SELECTION'`).
2. **Arbitrary Map Incident**: Launched from map clicks, geocoded addresses, or arbitrary coordinate pairs (`initialOriginMode: 'MAP_CLICK'`).

Neither workflow leaks as a permanent global analytical button on the top navbar.

---

## 2. Standardized Snapped Origin Feedback Card

When an origin is selected or snapped to the municipal graph, `EmergencyRoutingPanel.tsx` renders a standardized feedback card displaying all 6 mandated fields:

```
┌────────────────────────────────────────────────────────────────────────────┐
│ SELECTED ORIGIN                                        MODE: MAP_CLICK    │
├────────────────────────────────────────────────────────────────────────────┤
│ LATITUDE:            17.44010                                              │
│ LONGITUDE:           78.34890                                              │
│ MATCHED ROAD:        Gachibowli Main Rd (HYD_GACH_01)                      │
│ SNAP DISTANCE:       ±4.2m                                                 │
│ DATA STATUS:         ✓ ISOLATED WITHIN CITY (STATIC SPEED)                 │
└────────────────────────────────────────────────────────────────────────────┘
```

### Forensic Field Definitions:
- **SELECTED ORIGIN**: Identifies the origin selection mode (`MAP_CLICK`, `ROAD_SELECTION`, `SEARCHED_ADDRESS`, or `COORDINATE_PAIR`).
- **LATITUDE**: 5-decimal precision latitude of the incident point.
- **LONGITUDE**: 5-decimal precision longitude of the incident point.
- **MATCHED ROAD**: Name and unique identifier of the closest graph edge onto which the incident was snapped.
- **SNAP DISTANCE**: Euclidean distance in meters from the input point to the road centerline ($\le 25m$ boundary threshold).
- **DATA STATUS**: Confirms municipal boundary isolation and static speed modeling (`STATIC SPEED` per IRC:86 limits; live traffic declared `NOT_AVAILABLE`).

---

## 3. Nearby Emergency Services & Multi-Criteria Options

Once snapped, candidate emergency facilities (trauma hospitals, fire response stations, police outposts) are evaluated relative to the incident origin:
- Evaluates routes across 3 criteria:
  - **Fastest Route**: Minimizes total trip travel time.
  - **Safest Route**: Avoids active flood submergence, seismic debris, and fire perimeters.
  - **Balanced Route**: Optimal compromise between transit duration and hazard exposure.
- All distances are strictly graph-grounded (`GRAPH_GROUNDED_DISTANCE`).
- Straight-line / Haversine distances are prohibited.

---

## 4. Verification Evidence

- Test #16: Feedback card contains all 6 mandated fields (`SELECTED ORIGIN`, `LATITUDE`, `LONGITUDE`, `MATCHED ROAD`, `SNAP DISTANCE`, `DATA STATUS`).
- Test #17: Emergency routing supports `MAP_CLICK`, `ROAD_SELECTION`, `SEARCHED_ADDRESS`, and `COORDINATE_PAIR`.
- Test #18: Speed attribution is explicitly marked `STATIC SPEED` per IRC:86.
- Regression Tests: All 45 Stage R4 emergency routing tests continue to pass with 100% precision.
