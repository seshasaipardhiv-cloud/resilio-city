# Resilio City road and terrain audit

## What the map means

The satellite layer provides context beyond municipal limits. Streets visible in the imagery are pixels. Only vector road segments clipped to the supplied municipal polygon are part of the analysis. Holes and disjoint parts are preserved. The installed graph audit excludes supplemental streets. Additional mapped streets participate in the browser terrain screen. They enter the terrain inspection plan and stay outside saved routing. Purple image candidates stay separate. The audit in [TERRAIN-AUDIT.md](./TERRAIN-AUDIT.md) checks consistency with the installed data. There is no independent street inventory or cadastral survey in this audit.

The directory includes 55 ready datasets. The registry also lists Thrissur without a usable network. A sparse source remains sparse after clipping. Tirunelveli has just 398 retained segments. A source returning a normal response can still omit roads. The importer rejects incomplete Overpass responses, subdivides failed extents and merges duplicate way and node IDs before parsing. It requests a 0.01 degree margin around the municipal box. A way with every node outside that larger box can still be missed. An authoritative municipal road inventory with revision dates would provide a stronger coverage check.

For new cities the policy includes motorway through tertiary and their links, unclassified, residential, living street, service, road and qualifying tracks. It excludes pedestrian paths, area features, construction, proposed roads and private or prohibited access except explicit emergency permissions. Existing snapshots may lack original access or structure tags. Their historical eligibility cannot be reconstructed from missing attributes.

## What changed in the simulation

Earlier code could use placeholder elevations, assumed condition scores, sample events, simulated probabilities and seeded draws. One test of the legacy worker flagged all 398 Tirunelveli segments with modelled flood inputs. That count describes model output only. The legacy tools retain defaults and heuristic impact, cost and recovery calculations for comparison. Do not interpret them as inspection records. Terrain flags determine the inspection shortlist. They leave routing and stored road condition unchanged.

The default **Terrain & exposure** mode uses the backend's municipal network in a browser worker. The same terrain and input parameters produce the same road flags. One flag means the most exposed sample of a segment passed a selected threshold. Neither flag state establishes damage, closure or safe passage.

[Mapzen Terrarium](https://www.mapzen.com/blog/terrain-tile-service/) elevation tiles supply the terrain mesh and analysis grid. Elevation in metres is 256R + G + B/256 − 32768. The worker starts at zoom 12, coarsens large grids and includes a 48-cell margin. Pixel spacing is estimated at the middle latitude. Grid spacing and elevation accuracy are different quantities. Each polyline is sampled at up to half a pixel between samples. Slope is the central-difference ground gradient, which can differ substantially from road grade. The mesh drapes roads on the ground. This cannot determine the height of an overpass, tunnel or raised embankment. Tagged structures stay unknown for flood, heat and slope. A missing tile stops the terrain run.

## Models and assumptions

See [RESEARCH-GAPS.md](./RESEARCH-GAPS.md) for the recent publications, implementation choices and remaining validation needs.

- **Flood** uses the [USDA TR-55 chapter 2](https://infosys.ars.usda.gov/svn/code/third_party/climate/dat2par/tr55t.pdf) runoff equation with retention S = 25400/CN − 254 mm and initial loss 0.2S. The worker adds runoff over 48 passes. Burst redistributes a chosen share to the first 12 passes. Each pass drains up to the specified rate times duration divided by 48. It adapts the eight-neighbour flow direction of [O’Callaghan and Mark (1984)](https://www.sciencedirect.com/science/article/pii/S0734189X84800110) to the current water surface. Transfer is capped at one ninth of the downhill head difference and available storage. Water can leave at the grid edge. This redistribution rule is a project heuristic. The passes have no calibrated time scale. Rain, curve number and drainage are uniform scenario inputs. Rivers, culverts, sewers, tides, full catchments, flow velocity and local runoff calibration are absent.
- **Landslide** uses an effective-cohesion [infinite slope approximation](https://wsdot.wa.gov/publications/manuals/fulltext/M46-03/Chapter7.pdf). The factor of safety equals (1 − 9.81m/18) tan φ divided by the slope gradient for assumed saturated fraction m and friction angle φ. Add c(1 + g squared)/(18 D g) for positive gradient g, effective cohesion c in kPa and soil depth D in metres. The assumed soil unit weight is 18 kN/m³. Flat cells have no downslope component. There is no local soil profile, failure depth, runout or retaining-wall assessment.
- **Earthquake** uses the median bedrock equation from [Raghukanth and Iyengar (2007), Table 3](https://docs.openquake.org/oq-engine/3.16/reference/_modules/openquake/hazardlib/gsim/raghukanth_iyengar_2007.html) with hypocentral distance and magnitude. Applicability is limited to stable peninsular India. Other regions are extrapolations. Site gains interpolate in log intensity from 0.05 to 0.4 g and clamp beyond those anchors. Defaults are unity. Rupture geometry and structural fragility remain unmodelled.
- **Cyclone** uses an idealized normalized [Holland (1980)](https://journals.ametsoc.org/abstract/journals/mwre/108/8/1520-0493_1980_108_1212_aamotw_2_0_co_2.xml) radial wind profile with shape 1.5. A motion vector with the same radial taper is added to the tangential wind. Heading is clockwise from north. No gusts, shelter or surge are modelled.
- **Heat** approximates a dry [road surface energy balance](https://www.sciencedirect.com/science/article/pii/S1877705812018656) with emissivity 0.95, a 6.5 K/km lapse rate, sky temperature 10 K below air and convection coefficient 5.7 + 3.8 times wind in m/s. All are assumptions. Shade fraction reduces absorbed sunlight. Storage and thermal damage require additional data.
- **Wildfire** checks proximity to a user-defined ellipse at grid resolution using the semi-major axis, clockwise heading from north and length-to-width ratio. Equivalent radius scales cross-axis distance by the aspect ratio before taking the Euclidean norm. [Rothermel (1972)](https://research.fs.usda.gov/treesearch/32533) describes spread modelling that needs fuel and environmental inputs. This mode makes no spread prediction.

## Reproduce the checks

Use Node 24 or newer with installed project dependencies. From the repository root in PowerShell run

```powershell
npm.cmd --prefix backend-ts run build
npm.cmd --prefix frontend run build
$env:TEST_ALL_CITIES='1'
npm.cmd run test:local
npm.cmd run test:terrain
npm.cmd run test:terrain:live
```

The local tests exercise the API, registration in an isolated directory, boundary crossings, exclusion rules, incomplete provider replies, decoding, deterministic behaviour, slope, ponding, missing data and matching segment IDs. The citywide dry and wet checks use controlled terrain. The last command needs public tile access and reports the count of successfully checked cities. It can be limited to one city with `npm.cmd run test:terrain:live -- coimbatore`. A successful tile check establishes data availability only. Field validation would require independent road inventories, surveyed heights and time-matched hazard and closure observations held out from calibration.

