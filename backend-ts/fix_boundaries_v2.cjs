/**
 * STAGE 9.1 — AUTHORITATIVE BOUNDARY FETCHER
 * 
 * Uses:
 * 1. Nominatim to find correct OSM relation IDs (admin_level=6 municipal boundaries)
 * 2. polygons.openstreetmap.fr to download GeoJSON
 * 3. overpass.kumi.systems as Overpass endpoint (overpass-api.de is unreachable)
 * 
 * For each city, searches Nominatim for the city name with admin level 6/5
 * (Indian municipal corporations are typically admin_level=6 in OSM)
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const POLY_DIR = path.join(__dirname, 'municipal_polygons_cache');

// Cities: id, center, expected area, state
const CITIES = [
  { id: 'thiruvananthapuram', search: 'Thiruvananthapuram',  state: 'Kerala',         lat: 8.5241,  lon: 76.9366, exp: 214 },
  { id: 'pune',               search: 'Pune',                state: 'Maharashtra',    lat: 18.5204, lon: 73.8567, exp: 331 },
  { id: 'nashik',             search: 'Nashik',              state: 'Maharashtra',    lat: 20.0059, lon: 73.7898, exp: 259 },
  { id: 'tirupati',           search: 'Tirupati',            state: 'Andhra Pradesh', lat: 13.6288, lon: 79.4192, exp: 148 },
  { id: 'rajkot',             search: 'Rajkot',              state: 'Gujarat',        lat: 22.3039, lon: 70.8022, exp: 170 },
  { id: 'ahmedabad',          search: 'Ahmedabad',           state: 'Gujarat',        lat: 23.0225, lon: 72.5714, exp: 464 },
  { id: 'prayagraj',          search: 'Prayagraj',           state: 'Uttar Pradesh',  lat: 25.4358, lon: 81.8463, exp: 70  },
  { id: 'ranchi',             search: 'Ranchi',              state: 'Jharkhand',      lat: 23.3441, lon: 85.3096, exp: 175 },
  { id: 'gwalior',            search: 'Gwalior',             state: 'Madhya Pradesh', lat: 26.2183, lon: 78.1828, exp: 289 },
  { id: 'surat',              search: 'Surat',               state: 'Gujarat',        lat: 21.1702, lon: 72.8311, exp: 326 },
  { id: 'hubli',              search: 'Hubballi',            state: 'Karnataka',      lat: 15.3647, lon: 75.1240, exp: 202 },
  { id: 'vadodara',           search: 'Vadodara',            state: 'Gujarat',        lat: 22.3072, lon: 73.1812, exp: 204 },
  { id: 'agra',               search: 'Agra',                state: 'Uttar Pradesh',  lat: 27.1767, lon: 78.0081, exp: 188 },
  { id: 'indore',             search: 'Indore',              state: 'Madhya Pradesh', lat: 22.7196, lon: 75.8577, exp: 302 },
  { id: 'ludhiana',           search: 'Ludhiana',            state: 'Punjab',         lat: 30.9010, lon: 75.8573, exp: 310 },
  { id: 'dehradun',           search: 'Dehradun',            state: 'Uttarakhand',    lat: 30.3165, lon: 78.0322, exp: 300 },
  { id: 'thrissur',           search: 'Thrissur',            state: 'Kerala',         lat: 10.5276, lon: 76.2144, exp: 102 },
  { id: 'raipur',             search: 'Raipur',              state: 'Chhattisgarh',   lat: 21.2514, lon: 81.6296, exp: 167 },
  { id: 'bhopal',             search: 'Bhopal',              state: 'Madhya Pradesh', lat: 23.2599, lon: 77.4126, exp: 285 },
  { id: 'amritsar',           search: 'Amritsar',            state: 'Punjab',         lat: 31.6340, lon: 74.8723, exp: 152 },
  { id: 'meerut',             search: 'Meerut',              state: 'Uttar Pradesh',  lat: 28.9845, lon: 77.7064, exp: 142 },
  { id: 'lucknow',            search: 'Lucknow',             state: 'Uttar Pradesh',  lat: 26.8467, lon: 80.9462, exp: 349 },
  { id: 'kozhikode',          search: 'Kozhikode',           state: 'Kerala',         lat: 11.2588, lon: 75.7804, exp: 118 },
  { id: 'varanasi',           search: 'Varanasi',            state: 'Uttar Pradesh',  lat: 25.3176, lon: 82.9739, exp: 110 },
  // Also fix Mangaluru (manual polygon)
  { id: 'mangaluru',          search: 'Mangaluru',           state: 'Karnataka',      lat: 12.9141, lon: 74.8560, exp: 132 },
];

function httpsGet(hostname, path_) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname, path: path_, method: 'GET',
      headers: { 'User-Agent': 'ResilioCity-BoundaryAudit/4.0' }
    };
    const req = https.request(options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const loc = new URL(res.headers.location);
        return resolve(httpsGet(loc.hostname, loc.pathname + loc.search));
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${hostname}${path_}`));
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { reject(new Error(`Parse error: ${data.substring(0, 100)}`)); }
      });
    });
    req.on('error', reject);
    req.setTimeout(30000, () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

function overpassPost(query) {
  // Use kumi.systems mirror instead of overpass-api.de
  return new Promise((resolve, reject) => {
    const body = `data=${encodeURIComponent(query)}`;
    const options = {
      hostname: 'overpass.kumi.systems',
      path: '/api/interpreter',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'ResilioCity-BoundaryAudit/4.0'
      }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { reject(new Error('Parse: ' + data.substring(0, 200))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(60000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body); req.end();
  });
}

function bboxAreaKm2(minlat, minlon, maxlat, maxlon) {
  const latKm = (maxlat - minlat) * 111.0;
  const lonKm = (maxlon - minlon) * 111.0 * Math.cos(((maxlat + minlat) / 2) * Math.PI / 180);
  return latKm * lonKm;
}

async function findRelationViaNominatim(city) {
  // Search Nominatim for the city boundary
  const params = new URLSearchParams({
    city: city.search,
    state: city.state,
    country: 'India',
    format: 'json',
    limit: '10',
    addressdetails: '1',
    extratags: '1',
    featureType: 'city',
    countrycodes: 'in'
  });

  let results;
  try {
    results = await httpsGet('nominatim.openstreetmap.org', `/search?${params}`);
  } catch(e) {
    console.log(`  Nominatim error: ${e.message}`);
    return null;
  }

  // Filter for OSM relations with admin_level tags
  const relations = results.filter(r =>
    r.osm_type === 'relation' &&
    (r.class === 'boundary' || r.class === 'place') &&
    r.osm_id
  );

  console.log(`  Nominatim: ${results.length} results, ${relations.length} relations`);

  if (relations.length === 0) {
    // Try without featureType restriction
    const p2 = new URLSearchParams({
      q: `${city.search}, ${city.state}, India`,
      format: 'json',
      limit: '15',
      addressdetails: '1',
      extratags: '1',
      countrycodes: 'in'
    });
    try {
      const r2 = await httpsGet('nominatim.openstreetmap.org', `/search?${p2}`);
      relations.push(...r2.filter(r =>
        r.osm_type === 'relation' &&
        (r.class === 'boundary' || r.class === 'place') &&
        r.osm_id
      ));
      console.log(`  Fallback search: ${r2.length} results, ${relations.length} total relations`);
    } catch(e) {
      console.log(`  Fallback error: ${e.message}`);
    }
  }

  if (relations.length === 0) return null;

  // Score candidates by area match
  const scored = relations.map(r => {
    const bb = r.boundingbox; // [minlat, maxlat, minlon, maxlon]
    let bboxArea = 0;
    if (bb && bb.length === 4) {
      bboxArea = bboxAreaKm2(parseFloat(bb[0]), parseFloat(bb[2]), parseFloat(bb[1]), parseFloat(bb[3]));
    }
    const diff = city.exp > 0 ? Math.abs(bboxArea - city.exp) / city.exp : 1;
    const al = parseInt(r.extratags?.admin_level || r.address?.admin_level || '0');
    // Prefer admin_level=6 (municipal corp level)
    const levelScore = al === 6 ? 0 : al === 7 ? 0.1 : al === 5 ? 0.3 : 0.5;
    return { r, bboxArea, diff, score: diff + levelScore, al };
  }).sort((a, b) => a.score - b.score);

  for (const { r, bboxArea, diff, al } of scored.slice(0, 3)) {
    console.log(`    rel/${r.osm_id} al=${al || '?'} name="${r.display_name?.substring(0, 60)}" area≈${bboxArea.toFixed(0)}km² diff=${(diff*100).toFixed(0)}%`);
  }

  const best = scored[0];
  if (!best || best.diff > 5.0) {
    console.log(`  ✗ No good match (best diff=${best ? (best.diff*100).toFixed(0)+'%' : 'none'})`);
    return null;
  }

  return { rel_id: best.r.osm_id, display_name: best.r.display_name, bboxArea: best.bboxArea, al: best.al };
}

async function findRelationViaOverpass(city) {
  // Search by coordinates using is_in
  const query = `
[out:json][timeout:30];
is_in(${city.lat},${city.lon})->.a;
relation(pivot.a)["boundary"="administrative"]["admin_level"~"^[56]$"];
out tags bb;`;

  try {
    const result = await overpassPost(query);
    const elements = result.elements || [];
    console.log(`  Overpass is_in: ${elements.length} admin relations`);

    if (elements.length === 0) return null;

    const scored = elements.map(el => {
      const b = el.bounds;
      const bboxArea = b ? bboxAreaKm2(b.minlat, b.minlon, b.maxlat, b.maxlon) : 0;
      const diff = city.exp > 0 ? Math.abs(bboxArea - city.exp) / city.exp : 1;
      const al = parseInt(el.tags?.admin_level || '0');
      const levelScore = al === 6 ? 0 : al === 7 ? 0.1 : al === 5 ? 0.3 : 0.5;
      return { el, bboxArea, diff, score: diff + levelScore, al };
    }).sort((a, b) => a.score - b.score);

    for (const { el, bboxArea, diff, al } of scored.slice(0, 3)) {
      console.log(`    rel/${el.id} al=${al} name="${el.tags?.name}" area≈${bboxArea.toFixed(0)}km² diff=${(diff*100).toFixed(0)}%`);
    }

    const best = scored[0];
    if (!best || best.diff > 5.0) return null;
    return { rel_id: best.el.id, display_name: best.el.tags?.name, bboxArea: best.bboxArea, al: best.al };
  } catch(e) {
    console.log(`  Overpass is_in error: ${e.message}`);
    return null;
  }
}

async function downloadFromPolygonsFr(relId) {
  try {
    const geom = await httpsGet('polygons.openstreetmap.fr', `/get_geojson.py?id=${relId}&params=0`);
    if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
      return geom;
    }
    if (geom && geom.type === 'GeometryCollection' && geom.geometries) {
      // Take largest geometry
      return geom.geometries.reduce((a, b) =>
        JSON.stringify(a.coordinates || []).length >= JSON.stringify(b.coordinates || []).length ? a : b
      );
    }
  } catch(e) {
    console.log(`  polygons.fr error: ${e.message}`);
  }
  return null;
}

function buildGeomFromRelation(el) {
  const outerWays = (el.members || [])
    .filter(m => m.type === 'way' && (m.role === 'outer' || m.role === ''))
    .filter(m => m.geometry && m.geometry.length >= 2)
    .map(m => m.geometry.map(p => [p.lon, p.lat]));
  if (outerWays.length === 0) return null;

  const used = new Array(outerWays.length).fill(false);
  const rings = [];
  for (let s = 0; s < outerWays.length; s++) {
    if (used[s]) continue;
    used[s] = true;
    const ring = [...outerWays[s]];
    let safety = outerWays.length + 5;
    while (safety-- > 0) {
      const last = ring[ring.length - 1]; const first = ring[0];
      if (ring.length > 3 && Math.abs(last[0]-first[0]) < 1e-6 && Math.abs(last[1]-first[1]) < 1e-6) break;
      let found = false;
      for (let i = 0; i < outerWays.length; i++) {
        if (used[i]) continue;
        const seg = outerWays[i]; const sf = seg[0]; const sl = seg[seg.length-1];
        if (Math.abs(last[0]-sf[0]) < 1e-6 && Math.abs(last[1]-sf[1]) < 1e-6) {
          ring.push(...seg.slice(1)); used[i] = true; found = true; break;
        }
        if (Math.abs(last[0]-sl[0]) < 1e-6 && Math.abs(last[1]-sl[1]) < 1e-6) {
          ring.push(...[...seg].reverse().slice(1)); used[i] = true; found = true; break;
        }
      }
      if (!found) break;
    }
    if (ring.length >= 4) rings.push(ring);
  }
  const closedRings = rings.map(r => {
    const c = [...r]; const f = c[0]; const l = c[c.length-1];
    if (Math.abs(f[0]-l[0]) > 1e-7 || Math.abs(f[1]-l[1]) > 1e-7) c.push([...f]);
    return c;
  }).filter(r => r.length >= 4);
  if (closedRings.length === 0) return null;
  if (closedRings.length === 1) return { type: 'Polygon', coordinates: closedRings };
  return { type: 'MultiPolygon', coordinates: closedRings.map(r => [r]) };
}

async function downloadFromOverpass(relId) {
  try {
    const q = `[out:json][timeout:90]; relation(${relId}); out geom;`;
    const result = await overpassPost(q);
    const el = result.elements?.[0];
    if (!el) return null;
    return buildGeomFromRelation(el);
  } catch(e) {
    console.log(`  Overpass geom error: ${e.message}`);
    return null;
  }
}

async function processCity(city) {
  console.log(`\n=== ${city.id.toUpperCase()} (${city.search}, ${city.state}, exp ~${city.exp}km²) ===`);

  // Step 1: Find relation ID via Nominatim
  let found = await findRelationViaNominatim(city);
  
  // Step 2: Fallback to Overpass is_in if Nominatim didn't find it
  if (!found) {
    await new Promise(r => setTimeout(r, 1000));
    found = await findRelationViaOverpass(city);
  }

  if (!found) {
    console.log(`  ✗ Could not find relation`);
    return { status: 'NOT_FOUND' };
  }

  const { rel_id, display_name, bboxArea, al } = found;
  console.log(`  → Using rel/${rel_id} al=${al} area≈${bboxArea.toFixed(0)}km²`);

  await new Promise(r => setTimeout(r, 1000));

  // Step 3: Download polygon
  let geom = await downloadFromPolygonsFr(rel_id);
  
  if (!geom) {
    await new Promise(r => setTimeout(r, 1000));
    geom = await downloadFromOverpass(rel_id);
  }

  if (!geom) {
    console.log(`  ✗ Could not download polygon`);
    return { status: 'POLYGON_FAILED', rel_id, display_name };
  }

  // Step 4: Save
  const outPath = path.join(POLY_DIR, `${city.id}.json`);
  const geomStr = JSON.stringify(geom);
  fs.writeFileSync(outPath, geomStr);
  const sizekb = (geomStr.length / 1024).toFixed(1);

  // Quick sanity: check coords are near expected location
  const coords = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
  const lons = coords.map(c => c[0]);
  const lats = coords.map(c => c[1]);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const actualArea = bboxAreaKm2(minLat, minLon, maxLat, maxLon);

  console.log(`  ✓ SAVED ${city.id}.json (${sizekb}kb, ${geom.type})`);
  console.log(`    Coords: lon [${minLon.toFixed(4)}, ${maxLon.toFixed(4)}] lat [${minLat.toFixed(4)}, ${maxLat.toFixed(4)}]`);
  console.log(`    Area: ~${actualArea.toFixed(0)}km² vs expected ${city.exp}km²`);

  // Verify coords are plausible (within ~2 degrees of city center)
  const centerLon = (minLon + maxLon) / 2;
  const centerLat = (minLat + maxLat) / 2;
  const dist = Math.sqrt(Math.pow(centerLon - city.lon, 2) + Math.pow(centerLat - city.lat, 2));
  if (dist > 2.0) {
    console.log(`  ⚠ WARNING: Polygon center (${centerLon.toFixed(3)}, ${centerLat.toFixed(3)}) is far from expected (${city.lon}, ${city.lat}), dist=${dist.toFixed(2)}°`);
    return { status: 'WARNING_LOCATION', rel_id, display_name, bboxArea: actualArea.toFixed(0) };
  }

  return {
    status: 'SUCCESS',
    rel_id,
    display_name,
    admin_level: al,
    geom_type: geom.type,
    bbox_area_km2: actualArea.toFixed(1),
    expected_km2: city.exp,
    file_size_kb: sizekb,
  };
}

async function main() {
  const report = {};

  for (const city of CITIES) {
    const result = await processCity(city);
    report[city.id] = result;
    await new Promise(r => setTimeout(r, 2000));
  }

  console.log('\n\n=== FINAL REPORT ===');
  let ok = 0, warn = 0, fail = 0;
  for (const [id, r] of Object.entries(report)) {
    if (r.status === 'SUCCESS') {
      ok++;
      console.log(`✓ ${id}: rel/${r.rel_id} "${r.display_name?.substring(0,50)}" al=${r.admin_level} area=${r.bbox_area_km2}km²`);
    } else if (r.status === 'WARNING_LOCATION') {
      warn++;
      console.log(`⚠ ${id}: rel/${r.rel_id} LOCATION WARNING area=${r.bboxArea}km²`);
    } else {
      fail++;
      console.log(`✗ ${id}: ${r.status}${r.rel_id ? ' rel/'+r.rel_id : ''}`);
    }
  }
  console.log(`\nResult: ${ok} success, ${warn} warnings, ${fail} failed`);
  fs.writeFileSync('boundary_final_report.json', JSON.stringify(report, null, 2));
  console.log('Saved: boundary_final_report.json');
}

main().catch(console.error);
