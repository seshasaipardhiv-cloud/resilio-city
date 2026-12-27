# Resilio City | Road evidence and six-hazard screening

## What the dashboard can answer

Where would the specified conditions cross a chosen threshold on the mapped network? Which segments change when one assumption changes? Which field checks would distinguish a possible problem from a real defect?

The default worker samples a clipped network against terrain and scenario fields. The exercise uses the available research abstracts and article text as design evidence. It does not reproduce the authors' experiments. The following gaps describe transfer to this application. None of the papers establishes a city-specific damage function for all six hazards.

## Fourteen recent studies and the remaining evidence needed

| Published work | Gap when applying it here | Implementation and open validation |
|---|---|---|
| [Pluvial flooding in data-scarce cities](https://doi.org/10.1016/j.uclim.2025.102724) | A single storm total hides rainfall timing and uncertain loss rates. | Vary the fraction of runoff shifted to the first quarter and the drainage capacity. Compare against observed hyetographs and road ponding logs. |
| [Flood model resolution and complexity](https://doi.org/10.1111/jfr3.70187) | DEM resolution can hide low spots. A fine-looking line can imply false precision. | Show native grid spacing and sample the actual grid in the inspector. Test against surveyed profiles and high-resolution terrain before using site depths. |
| [Urban drainage and road inundation on plain terrain](https://doi.org/10.1016/j.jenvman.2026.129199) | Flat streets lack strong downhill gradients and drains can dominate flow. | Remove water up to capacity each pass and test uniform flat terrain. Sewer geometry, inlets, blockage and backwater require a coupled model. |
| [Slope stability and soil depth](https://doi.org/10.3390/app15020936) | A single assumed soil thickness hides the dependence of cohesion on depth. | Include effective cohesion and soil thickness and test depth sensitivity. Obtain borehole data and distributions for probabilistic claims. |
| [Root cohesion and land use](https://doi.org/10.1080/19475705.2025.2569797) | Slope alone cannot resolve vegetation or subsurface hydraulic variation. | Allow surveyed effective soil plus root cohesion and saturation as assumptions. Local root, soil and conductivity maps are absent. |
| [Intensity-dependent site amplification for Greater Srinagar](https://doi.org/10.1016/j.soildyn.2024.109120) | Bedrock shaking can differ from local surface shaking. | Specify two site factors and interpolate in log PGA. The anchor values are project choices. Regional ground response profiles and records are still needed. |
| [Smartphone measurements of urban shaking](https://doi.org/10.1038/s41467-025-64543-3) | Local variability is unresolved by a regional attenuation law. | Show point-level modeled shaking separately from dated evidence. There is no accelerometer assimilation. Validate residuals against independent stations. |
| [Parametric cyclone wind fields and surge](https://doi.org/10.1016/j.oceaneng.2025.123469) | Parametric wind error can propagate to other hazards. | Separate wind from flood and surge and expose track heading and motion. Validate wind radii and field errors against observed tracks. No surge estimates. |
| [Cyclone wind and wave asymmetry from SAR](https://doi.org/10.1029/2025GL116600) | A symmetric radial field cannot distinguish opposite sides of a moving storm. | Add tapered vector translation and test side reversal. This approximation has no fitted wind shear, gust or urban shelter terms. |
| [Satellite wildfire perimeters and spread-rate adjustment](https://doi.org/10.3390/rs17162824) | A circle cannot represent directional exposure. | Set an elliptical footprint with orientation and aspect ratio. Compare its overlap with observed fire perimeters. There is no fuel, wind or rate-of-spread inversion. |
| [Resolution and agreement between burned-area products](https://doi.org/10.3390/fire8040126) | Boundary uncertainty changes road intersections. | Vary extent and inspect added or removed flags. Require multiple independent perimeter products for local agreement metrics. |
| [Field experiment on mineral-based cool asphalt](https://www.sciencedirect.com/science/article/pii/S0360132326002891) | Uniform absorbed solar energy overlooks surface and shade differences. | Vary albedo and shade independently and test both directions. Validate against time-stamped surface thermometry and material samples. |
| [Large-scale cool pavement field study](https://www.sciencedirect.com/science/article/pii/S2212095526002026) | Reflectance ages and surface and air temperatures differ. | Change albedo between runs while holding weather fixed. Surface equilibrium is reported separately from the air input. No local aging curve or rutting forecast. |
| [Smartphone-based pavement condition assessment](https://doi.org/10.1016/j.measurement.2025.119787) | Detecting a street says little about its roughness or defect depth. | Separate mapped smoothness, estimated RCI and operator-supplied measured evidence. Verify road matches, dates, sampling coverage and device calibration before use. |

## How to read a run

1. Select **Terrain & exposure**, choose a hazard, check the input units and note the terrain cell size. Run the scenario. In the results drawer, select a flagged segment or pick any mapped line.
2. The inspector traces the selected line in both directions across matching endpoints with the same name. It stops at ambiguous branches and the municipal boundary. Divided roads, name variants and missing links can shorten the trace. A and B are mapped endpoints only.
3. In **3D road**, start in **3D structure**. Drag to orbit, pinch or scroll to zoom, and use Pan to move. Double-click to reframe. The distance slider follows up to 36 metres of the mapped alignment at a time. Select a layer to isolate it and select it again to restore the others. The paved cross-section is schematic, with example layer thicknesses at 4? vertical scale. Width uses the road record when available and otherwise assumes 3.5 m per lane. The fallback is two lanes. **Dotted route** shows the connected corridor with symbolic width. Use the distance control to compare ground elevation and local values. Displayed terrain is sampled ground, including under bridges. The vertical scale is labeled. Water depth is model ponding above ground. It does not measure pothole depth.
4. Change one parameter and rerun on the same network. The comparison counts added and removed flags, excludes unassessed segments, and lists changed settings. A threshold change alone can change counts. Missing terrain or missing structures are never counted as observed safe roads.
5. **Budget settings** in the scenario sidebar accepts a budget in crore rupees. **Results ? Budget plan** lists only matched targets from a completed run. The editable starting assumption is ?5 crore with the project's surface treatment rate of ?4,500 per metre. The rates are estimates. Confirm the treatment and supply a current local rate before applying it. Minimum, Balanced and Full set the budget needed to cover at least 25%, 50% and 100% of candidate length respectively, using whole segments in ranked order. Lower slope safety factor or lower wildfire equivalent radius ranks first. Other hazards rank higher values first. Each line is an inspection candidate. Optional budget allocation uses whole clipped lengths and a user-entered rate, skipping unaffordable segments. The export includes all candidates. It does not authorize repairs.
6. **Legacy models / experimental** retains the older backend comparison tools with their own assumptions and defaults. Its estimates remain separate from terrain screening. Historical reports and satellite imagery cannot establish current safety. Nearby services use distance, with no guarantee of operational status, reachable routes or dispatch time.

## Connecting external sources

- **Names** — The persistent map uses OpenStreetMap. Configure the server environment variable `GOOGLE_MAPS_API_KEY` with a restricted Geocoding API key for on-demand lookup in **Names & routes**. The loopback endpoint requests a route for the selected point, returns alternatives, and specifies no storage. An external Google Maps link also works without an API key. [Reverse geocoding](https://developers.google.com/maps/documentation/geocoding/requests-reverse-geocoding) can be approximate. It cannot establish the official endpoints of a named road. Check the municipal street register for that. Review [attribution and usage requirements](https://developers.google.com/maps/documentation/geocoding/policies) before deployment.
- **Field measurements** — No live survey subscription is bundled. An authorized operator can point `RESILIO_SURVEY_DIR` at a trusted directory outside the served project. Supply a JSON array at `<normalized-city-id>.json` in the existing `RoadObservationProvenanceRecord` schema, using the displayed segment IDs. Replace the file atomically as records arrive. The inspector polls every minute while open, accepts verified direct or official records with valid ordering and integrity checks, excludes fixtures and inferred data, and displays the observation date and provider. Source verification is the operator's responsibility. A checksum does not establish authenticity. Missing depth remains unmeasured. An old survey is historical evidence.
- **Coverage** — Missing satellite, terrain, station or survey services should be treated as missing evidence. Image detections remain separate candidates until reviewed. The installed network audit omits browser-only additions.

## Reproducible checks

Run after building both packages with Node 24 or later, from the repository root.

```powershell
node --test tests/budget-section.test.mjs tests/coverage.test.mjs tests/terrain.test.mjs tests/road-atlas.test.mjs tests/road-study.test.mjs tests/dashboard.test.mjs
python tests/test_road_vision.py
$env:TEST_ALL_CITIES='1'
node --expose-gc tests/full-stack.mjs
node --expose-gc tests/audit-terrain.mjs
```

The network audit uses real mapped coordinates with controlled terrain and test scenarios. See [TERRAIN-AUDIT.md](./TERRAIN-AUDIT.md). Component rendering and a static scan of button handlers do not exercise browser hit testing, WebGL, CSS layout, third-party feeds or every interactive workflow.

