# Road coverage and nearby stations

## Map controls

Select a city. For a municipality fitting one query, the browser checks OpenStreetMap automatically unless a recent result is saved. **Scan roads → Scan entire city** also works for larger cities and for a manual refresh. Scans run sequentially across overlapping boxes. **Check map centre** keeps the smaller neighbourhood lookup. Both paths retain road segments inside the polygon and split lines at holes.

The shipped Agra file has 25,993 original features and yields 26,010 segments after clipping and splitting. Its metadata also counts outside candidates in a larger source total. Neither number measures the percentage of real roads mapped. The installed coverage audit in TERRAIN-AUDIT.md predates browser additions.

- **Pale green** indicates missing condition data. Additional mapped streets use the same palette as saved roads. Known smoothness tags can change the band. Terrain flags appear in orange or red, and add streets to the inspection plan. Routing uses the saved graph. Shared spans are compared by rounded endpoints. Map revisions and different sampling can produce near-duplicates.
- **Purple** indicates image-derived candidates. Review against independent imagery and municipal records before using these for engineering. A prediction can follow a riverbank, roof or path. Shadows and tree cover can conceal roads. These lines are omitted from exposure, dispatch, routing and cost calculations.
- The satellite background is continuous outside the city. Road overlays are clipped at the boundary. Hospitals and emergency stations can be returned outside city limits if they are in the selected search radius.

## Finding hospitals, police and fire stations

Select a road, then **Nearby services**. Picking a segment or ranked result after simulation opens the same inspector. On a line selection, the origin is the nearest point on the line to the click. List selections use half the polyline length. A mapped incident point supplies its own coordinates.

Choose 2, 5, 10 or 20 km. The first group contains the nearest result for each available service. Selecting a type filters the list, and selecting it again restores all types. **Show on map** centres a pin. **Back to road** restores the road. External directions use the selected road point and mapped station location. They ignore simulated closures. The older route planner uses its own limited catalogue.

Lookups use hospital, police and fire station amenities and healthcare hospitals in OpenStreetMap. For areas, the returned centre may differ from the entrance. Distances are great-circle estimates. Road closures, traffic, staffing, open hours, equipment, beds, emergency departments and dispatch times are unverified. No station results or connection failures are evidence of absence. This is a planning interface.

The browser requests a rounded neighbourhood from Overpass and filters distances locally. Recent results can be used for an hour, or for up to seven days if the service fails. City scans save additions and station records locally for seven days. Coverage may be incomplete. Source and attribution are [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Vision scans

Choose **Scan roads** and select one or more licensed north-up RGB GeoTIFFs with pixel-area georeferencing in EPSG 4326 or 3857. For one PNG, JPEG or WebP enter exact west, south, east and north bounds in decimal degrees. Manual bounds assume a geographic grid. Use 128–4096 pixels per side and at most 24 MB per image. For city mosaics, select adjacent GeoTIFF crops together. The current map screenshot has overlays and does not provide a clean georeferenced input. [Esri’s extraction conditions](https://www.esri.com/arcgis-blog/products/arcgis-living-atlas/imagery/learn-to-use-ai-to-extract-information-from-world-imagery) limit automated use of World Imagery.

The first scan requests [SegFormer B0 satellite weights](https://huggingface.co/Pranilllllll/segformer-satellite-segementation) or accepts the original model.safetensors file offline. The server checks its SHA-256 before loading. It uses a local configuration, no remote model code, and the road class at index 2. Python runs locally on CPU or CUDA. The app processes overlapping 512-pixel patches with 32 pixels of context at each edge, thresholds the road class at 0.60, skeletonizes the mask and clips centre lines. The threshold has not been calibrated for Agra. Adjacent files are processed independently. High scores do not prove connectivity or public access.

Use the Python environment specified by RESILIO_PYTHON or the system python. Dependencies are in backend-ts/scripts/requirements-vision.txt. Input imagery goes to the local server process only. Model weights are cached under backend-ts/.cache/vision. The normal map and station features work without this model.

## Checks

Run `npm.cmd run test:coverage` for road selection, facility filtering, full-city scan geometry, controlled image tests and the SegFormer tensor contract. Run `npm.cmd run test:local` for the HTTP handlers. Tests use controlled provider responses. The vision tests exercise the architecture and known masks without claiming trained-model accuracy or successful external downloads.

