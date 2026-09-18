# STAGE R8.4 — FLOOD EXTENT VS. FLOOD DEPTH VALIDATION AUDIT
## Disaggregation of Satellite Radar Surface Water Masks from Vertical Inundation Depths

**Resilio City Resilience Engine — Stage R8.4**  
**Audit Standard**: Remote Sensing Physics & Zero Depth Fabrication  
**Status**: 100% Compliant

---

## 1. Remote Sensing Physics: Extent vs. Depth

A pervasive error in urban flood digital twins is treating satellite radar surface water masks (e.g. Copernicus Sentinel-1 Synthetic Aperture Radar) as "observed flood depth."

### The Physical Reality
- **Radar Backscatter ($\sigma^0$)**: Spaceborne C-band radar (5.405 GHz) emits microwave pulses that undergo specular reflectance on smooth water surfaces, appearing as low backscatter (dark pixels).
- **What Radar Measures**: Binary presence or absence of open water surfaces:
  $$\text{SAR}(x, y) \in \{\text{WATER}, \text{DRY}\}$$
- **What Radar CANNOT Measure**: Vertical water depth $d(x, y)$ in meters. Inverting depth from SAR requires high-resolution sub-meter LiDAR Digital Terrain Models (DTMs) and hydraulic boundary enforcement, which are classified and unavailable across Indian metropolitan centers.

---

## 2. Sentinel-1 SAR Ingestion Contract

In `FloodObservationStore` and `FloodEvidenceProvider`, Sentinel-1 data (`EV_SENTINEL1_SAR_FLOOD_EXTENT`) is strictly ingested with:
```typescript
water_depth_available: false,
water_extent_available: true,
polygons: [
  {
    polygon_id: 'SAR_EXTENT_COASTAL_SECTOR',
    has_depth: false,
    depth_m: 0.0,
    uncertainty_sd_m: 0.0,
    spatial_resolution_m: 10
  }
]
```

---

## 3. Strict Code-Level Enforcement (Gate H)

When a road corridor intersects the Sentinel-1 SAR extent polygon without an accompanying ground-truth depth survey:

1. **Zero Fabrication**: The system refuses to fabricate an arbitrary depth (e.g. $0.3\text{ m}$ or $0.5\text{ m}$).
2. **Explicit Status**:
   - `water_depth_m`: $0.000\text{ m}$
   - `flooded`: `true`
   - `status`: `'DEPTH_UNAVAILABLE_EXTENT_ONLY'`
   - `quality`: `'RADAR_SAR_EXTENT_NO_DEPTH'`
3. **Metric Restriction**:
   - Extent products **CANNOT** be included in MAE, RMSE, or Bias calculations.
   - Any evaluation attempting to compute depth error on an extent-only layer is rejected.

---

## 4. Valid Extent-Only Metrics

Extent-only products can be evaluated purely as binary spatial classification:
- **Intersection over Union (IoU)**:
  $$\text{IoU} = \frac{|\mathcal{P}_{\text{flooded}} \cap \mathcal{O}_{\text{flooded}}|}{|\mathcal{P}_{\text{flooded}} \cup \mathcal{O}_{\text{flooded}}|}$$
- **Precision / Recall / F1-Score**:
  $$F_1 = 2 \cdot \frac{\text{Precision} \cdot \text{Recall}}{\text{Precision} + \text{Recall}}$$

**Conclusion**: Satellite radar data is preserved for spatial boundary validation without fabricating unscientific depth values.
