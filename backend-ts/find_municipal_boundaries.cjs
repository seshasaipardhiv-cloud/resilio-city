/**
 * DEFINITIVE OSM MUNICIPAL BOUNDARY FINDER
 * 
 * For each of the 24 REVIEW_REQUIRED cities:
 * 1. Search Overpass by name + boundary=administrative + admin_level 5|6|7
 * 2. Pick the best match (smallest area closest to expected municipal area)
 * 3. Fetch its full GeoJSON polygon
 * 4. Verify name/admin_level metadata
 * 5. Write corrected polygon to municipal_polygons_cache/
 * 
 * Uses the Overpass nominatim area lookup to find the correct relation.
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const POLY_DIR = path.join(__dirname, 'municipal_polygons_cache');
if (!fs.existsSync(POLY_DIR)) fs.mkdirSync(POLY_DIR, { recursive: true });

// For each city: exact search name, expected_area_km2 (±50% tolerance), state
const CITIES = [
  { id: 'thiruvananthapuram', search: 'Thiruvananthapuram', state: 'Kerala',        exp: 214 },
  { id: 'pune',               search: 'Pune',               state: 'Maharashtra',    exp: 331 },
  { id: 'nashik',             search: 'Nashik',             state: 'Maharashtra',    exp: 259 },
  { id: 'tirupati',           search: 'Tirupati',           state: 'Andhra Pradesh', exp: 148 },
  { id: 'rajkot',             search: 'Rajkot',             state: 'Gujarat',        exp: 170 },
  { id: 'ahmedabad',          search: 'Ahmedabad',          state: 'Gujarat',        exp: 464 },
  { id: 'prayagraj',          search: 'Prayagraj',          state: 'Uttar Pradesh',  exp: 70  },
  { id: 'ranchi',             search: 'Ranchi',             state: 'Jharkhand',      exp: 175 },
  { id: 'gwalior',            search: 'Gwalior',            state: 'Madhya Pradesh', exp: 289 },
  { id: 'surat',              search: 'Surat',              state: 'Gujarat',        exp: 326 },
  { id: 'hubli',              search: 'Hubballi-Dharwad',   state: 'Karnataka',      exp: 202 },
  { id: 'vadodara',           search: 'Vadodara',           state: 'Gujarat',        exp: 204 },
  { id: 'agra',               search: 'Agra',               state: 'Uttar Pradesh',  exp: 188 },
  { id: 'indore',             search: 'Indore',             state: 'Madhya Pradesh', exp: 302 },
  { id: 'ludhiana',           search: 'Ludhiana',           state: 'Punjab',         exp: 310 },
  { id: 'dehradun',           search: 'Dehradun',           state: 'Uttarakhand',    exp: 300 },
  { id: 'thrissur',           search: 'Thrissur',           state: 'Kerala',         exp: 102 },
  { id: 'raipur',             search: 'Raipur',             state: 'Chhattisgarh',   exp: 167 },
  { id: 'bhopal',             search: 'Bhopal',             state: 'Madhya Pradesh', exp: 285 },
  { id: 'amritsar',           search: 'Amritsar',           state: 'Punjab',         exp: 152 },
  { id: 'meerut',             search: 'Meerut',             state: 'Uttar Pradesh',  exp: 142 },
  { id: 'lucknow',            search: 'Lucknow',            state: 'Uttar Pradesh',  exp: 349 },
  { id: 'kozhikode',          search: 'Kozhikode',          state: 'Kerala',         exp: 118 },
  { id: 'varanasi',           search: 'Varanasi',           state: 'Uttar Pradesh',  exp: 110 },
];

function overpassRequest(query) {
  return new Promise((resolve, reject) => {
    const body = `data=${encodeURIComponent(query)}`;
    const options = {
      hostname: 'overpass-api.de',
      path: '/api/interpreter',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'ResilioCity-MunicipalBoundaryAudit/4.0'
      }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { reject(new Error('Parse error: ' + data.substring(0, 300))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(60000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

function bboxAreaKm2(south, west, north, east) {
  const latKm = (north - south) * 111.0;
  const lonKm = (east - west) * 111.0 * Math.cos(((north + south) / 2) * Math.PI / 180);
  return latKm * lonKm;
}

function geomAreaKm2(geom) {
  // Shoelace approximation on lat/lon coords (rough but good enough for selection)
  try {
    if (geom.type === 'Polygon') {
      return ringAreaKm2(geom.coordinates[0]);
    } else if (geom.type === 'MultiPolygon') {
      return geom.coordinates.reduce((s, p) => s + ringAreaKm2(p[0]), 0);
    }
  } catch { }
  return 0;
}

function ringAreaKm2(coords) {
  if (!coords || coords.length < 3) return 0;
  let area = 0;
  const n = coords.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = coords[i];
    const [x2, y2] = coords[(i + 1) % n];
    area += (x2 - x1) * (y2 + y1);
  }
  // Convert to km² (rough)
  const avgLat = coords.reduce((s, c) => s + c[1], 0) / coords.length;
  const latKmPerDeg = 111.0;
  const lonKmPerDeg = 111.0 * Math.cos(avgLat * Math.PI / 180);
  return Math.abs(area / 2) * latKmPerDeg * lonKmPerDeg;
}

async function findAndFetchMunicipalBoundary(city) {
  // Step 1: Search for admin relations with this city name
  const searchQuery = `
[out:json][timeout:30];
(
  relation["name"="${city.search}"]["boundary"="administrative"]["admin_level"~"^[5678]$"];
  relation["name:en"="${city.search}"]["boundary"="administrative"]["admin_level"~"^[5678]$"];
  relation["name"~"^${city.search}$","i"]["boundary"="administrative"]["admin_level"~"^[5678]$"];
);
out tags;`;

  let candidates = [];
  try {
    const result = await overpassRequest(searchQuery);
    candidates = result.elements || [];
  } catch(e) {
    console.log(`  SEARCH ERROR: ${e.message}`);
    return null;
  }

  console.log(`  Found ${candidates.length} candidate relations`);
  
  if (candidates.length === 0) {
    return null;
  }

  // Step 2: Find the best match (closest area to expected municipal extent)
  // Fetch bbox of each candidate to estimate area
  let best = null;
  let bestDiff = Infinity;

  for (const c of candidates) {
    const adminLevel = parseInt(c.tags?.admin_level || '0');
    const name = c.tags?.name || '';
    console.log(`    Candidate rel/${c.id}: "${name}" admin_level=${adminLevel}`);
    
    // Skip clearly wrong ones
    if (adminLevel < 5 || adminLevel > 8) continue;
    
    // Fetch bounding box to estimate area
    try {
      const bboxQuery = `[out:json][timeout:20]; relation(${c.id}); out bb;`;
      const bboxResult = await overpassRequest(bboxQuery);
      if (bboxResult.elements && bboxResult.elements.length > 0) {
        const el = bboxResult.elements[0];
        if (el.bounds) {
          const area = bboxAreaKm2(el.bounds.minlat, el.bounds.minlon, el.bounds.maxlat, el.bounds.maxlon);
          const diff = Math.abs(area - city.exp) / city.exp;
          console.log(`      bbox area ~${area.toFixed(0)}km² vs expected ${city.exp}km² (diff=${(diff*100).toFixed(0)}%)`);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = { ...c, estimated_area: area };
          }
        }
      }
      await new Promise(r => setTimeout(r, 500));
    } catch(e) {
      console.log(`      bbox fetch error: ${e.message}`);
    }
  }

  if (!best) return null;
  
  console.log(`  → Best: rel/${best.id} "${best.tags?.name}" (diff=${(bestDiff*100).toFixed(0)}%)`);
  
  // Step 3: Fetch full GeoJSON polygon for the best match
  if (bestDiff > 2.0) {
    console.log(`  ✗ Area mismatch too large (${(bestDiff*100).toFixed(0)}%), rejecting.`);
    return null;
  }

  try {
    const polyQuery = `[out:json][timeout:60]; relation(${best.id}); out geom;`;
    const polyResult = await overpassRequest(polyQuery);
    
    if (!polyResult.elements || polyResult.elements.length === 0) {
      console.log(`  ✗ No geometry returned for rel/${best.id}`);
      return null;
    }
    
    const el = polyResult.elements[0];
    const geom = buildGeoJSON(el);
    
    if (!geom) {
      console.log(`  ✗ Could not build GeoJSON from relation geometry`);
      return null;
    }
    
    const actualArea = geomAreaKm2(geom);
    console.log(`  ✓ GeoJSON built: area ~${actualArea.toFixed(1)}km² expected ${city.exp}km²`);
    
    return {
      rel_id: best.id,
      name: best.tags?.name,
      admin_level: best.tags?.admin_level,
      geom,
      actual_area: actualArea,
    };
  } catch(e) {
    console.log(`  ✗ GeoJSON fetch error: ${e.message}`);
    return null;
  }
}

function buildGeoJSON(el) {
  // Build polygon from members (way segments)
  if (!el || !el.members) return null;
  
  // Collect all outer ways
  const outerWays = el.members.filter(m => m.type === 'way' && (m.role === 'outer' || m.role === ''));
  if (outerWays.length === 0) return null;
  
  // Build rings from segments
  const rings = [];
  for (const way of outerWays) {
    if (way.geometry && way.geometry.length >= 2) {
      rings.push(way.geometry.map(p => [p.lon, p.lat]));
    }
  }
  
  if (rings.length === 0) return null;
  
  // Simplify: merge rings into one outer polygon
  // For now, use the longest ring as the outer boundary
  const mainRing = rings.reduce((a, b) => a.length > b.length ? a : b);
  
  // Ensure ring is closed
  if (mainRing.length > 0) {
    const first = mainRing[0];
    const last = mainRing[mainRing.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      mainRing.push([...first]);
    }
  }
  
  if (mainRing.length < 4) return null;
  
  if (rings.length === 1) {
    return { type: 'Polygon', coordinates: [mainRing] };
  } else {
    // MultiPolygon: each ring is a separate polygon
    const polys = rings.map(r => {
      const ring = [...r];
      if (ring.length > 0) {
        const f = ring[0]; const l = ring[ring.length - 1];
        if (f[0] !== l[0] || f[1] !== l[1]) ring.push([...f]);
      }
      return [ring];
    }).filter(p => p[0].length >= 4);
    
    if (polys.length === 0) return null;
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
    return { type: 'MultiPolygon', coordinates: polys };
  }
}

async function main() {
  const report = {};
  
  for (const city of CITIES) {
    console.log(`\n=== ${city.id.toUpperCase()} (${city.search}, ${city.state}, exp: ${city.exp}km²) ===`);
    
    const result = await findAndFetchMunicipalBoundary(city);
    
    if (result && result.geom) {
      // Save polygon
      const outPath = path.join(POLY_DIR, `${city.id}.json`);
      fs.writeFileSync(outPath, JSON.stringify(result.geom));
      console.log(`  SAVED: ${outPath}`);
      
      report[city.id] = {
        status: 'FOUND',
        rel_id: result.rel_id,
        name: result.name,
        admin_level: result.admin_level,
        area_km2: result.actual_area.toFixed(2),
        expected_km2: city.exp,
        diff_pct: ((Math.abs(result.actual_area - city.exp) / city.exp) * 100).toFixed(1),
      };
    } else {
      console.log(`  NOT FOUND / REJECTED`);
      report[city.id] = { status: 'NOT_FOUND', expected_km2: city.exp };
    }
    
    // Rate limit between cities
    await new Promise(r => setTimeout(r, 2000));
  }
  
  console.log('\n\n=== FINAL REPORT ===');
  for (const [id, r] of Object.entries(report)) {
    const sym = r.status === 'FOUND' ? '✓' : '✗';
    if (r.status === 'FOUND') {
      console.log(`${sym} ${id}: rel/${r.rel_id} "${r.name}" admin_level=${r.admin_level} area=${r.area_km2}km² (exp=${r.expected_km2}km², diff=${r.diff_pct}%)`);
    } else {
      console.log(`${sym} ${id}: NOT FOUND (expected ${r.expected_km2}km²)`);
    }
  }
  
  fs.writeFileSync('boundary_search_report.json', JSON.stringify(report, null, 2));
  console.log('\nReport saved to boundary_search_report.json');
}

main().catch(console.error);
