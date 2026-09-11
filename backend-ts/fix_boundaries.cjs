/**
 * CORRECT APPROACH: Find municipal boundaries by searching for admin_level=6
 * relations that CONTAIN the city center coordinates.
 * 
 * In India, OSM admin_level mapping:
 *   4 = State
 *   5 = District (revenue district) ← WRONG for us
 *   6 = Municipal Corporation / ULB ← CORRECT for us
 *   7 = Town / Tehsil / Mandal
 *   8 = Ward / Village
 *
 * Strategy: For each city, find all admin_level=5,6 boundaries whose 
 * bounding box contains the city center. Then pick the one with area
 * closest to expected municipal area.
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const POLY_DIR = path.join(__dirname, 'municipal_polygons_cache');

const CITIES = [
  // id, name, center_lat, center_lon, expected_area_km2
  { id: 'thiruvananthapuram', name: 'Thiruvananthapuram',  lat: 8.5241,  lon: 76.9366, exp: 214 },
  { id: 'pune',               name: 'Pune',                lat: 18.5204, lon: 73.8567, exp: 331 },
  { id: 'nashik',             name: 'Nashik',              lat: 20.0059, lon: 73.7898, exp: 259 },
  { id: 'tirupati',           name: 'Tirupati',            lat: 13.6288, lon: 79.4192, exp: 148 },
  { id: 'rajkot',             name: 'Rajkot',              lat: 22.3039, lon: 70.8022, exp: 170 },
  { id: 'ahmedabad',          name: 'Ahmedabad',           lat: 23.0225, lon: 72.5714, exp: 464 },
  { id: 'prayagraj',          name: 'Prayagraj',           lat: 25.4358, lon: 81.8463, exp: 70  },
  { id: 'ranchi',             name: 'Ranchi',              lat: 23.3441, lon: 85.3096, exp: 175 },
  { id: 'gwalior',            name: 'Gwalior',             lat: 26.2183, lon: 78.1828, exp: 289 },
  { id: 'surat',              name: 'Surat',               lat: 21.1702, lon: 72.8311, exp: 326 },
  { id: 'hubli',              name: 'Hubballi-Dharwad',    lat: 15.3647, lon: 75.1240, exp: 202 },
  { id: 'vadodara',           name: 'Vadodara',            lat: 22.3072, lon: 73.1812, exp: 204 },
  { id: 'agra',               name: 'Agra',                lat: 27.1767, lon: 78.0081, exp: 188 },
  { id: 'indore',             name: 'Indore',              lat: 22.7196, lon: 75.8577, exp: 302 },
  { id: 'ludhiana',           name: 'Ludhiana',            lat: 30.9010, lon: 75.8573, exp: 310 },
  { id: 'dehradun',           name: 'Dehradun',            lat: 30.3165, lon: 78.0322, exp: 300 },
  { id: 'thrissur',           name: 'Thrissur',            lat: 10.5276, lon: 76.2144, exp: 102 },
  { id: 'raipur',             name: 'Raipur',              lat: 21.2514, lon: 81.6296, exp: 167 },
  { id: 'bhopal',             name: 'Bhopal',              lat: 23.2599, lon: 77.4126, exp: 285 },
  { id: 'amritsar',           name: 'Amritsar',            lat: 31.6340, lon: 74.8723, exp: 152 },
  { id: 'meerut',             name: 'Meerut',              lat: 28.9845, lon: 77.7064, exp: 142 },
  { id: 'lucknow',            name: 'Lucknow',             lat: 26.8467, lon: 80.9462, exp: 349 },
  { id: 'kozhikode',          name: 'Kozhikode',           lat: 11.2588, lon: 75.7804, exp: 118 },
  { id: 'varanasi',           name: 'Varanasi',            lat: 25.3176, lon: 82.9739, exp: 110 },
];

function overpassPost(query) {
  return new Promise((resolve, reject) => {
    const body = `data=${encodeURIComponent(query)}`;
    const options = {
      hostname: 'overpass-api.de',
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
    req.setTimeout(45000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

function bboxAreaKm2(minlat, minlon, maxlat, maxlon) {
  const latKm = (maxlat - minlat) * 111.0;
  const lonKm = (maxlon - minlon) * 111.0 * Math.cos(((maxlat + minlat) / 2) * Math.PI / 180);
  return latKm * lonKm;
}

async function findBestRelation(city) {
  // Find all admin_level 5 and 6 boundaries containing city center
  const query = `
[out:json][timeout:30];
is_in(${city.lat},${city.lon})->.a;
(
  relation(pivot.a)["boundary"="administrative"]["admin_level"~"^[56]$"];
);
out tags bb;`;

  let result;
  try {
    result = await overpassPost(query);
  } catch(e) {
    console.log(`  ERROR: ${e.message}`);
    return null;
  }

  const elements = result.elements || [];
  console.log(`  ${elements.length} admin relations contain city center (lat=${city.lat}, lon=${city.lon})`);

  if (elements.length === 0) {
    // Try broader search: all admin boundaries in region
    const q2 = `
[out:json][timeout:30];
(
  relation["boundary"="administrative"]["admin_level"~"^[56]$"]
    ["name"~"${city.name}","i"];
);
out tags bb;`;
    try {
      const r2 = await overpassPost(q2);
      const el2 = r2.elements || [];
      console.log(`  Fallback name search: ${el2.length} results`);
      elements.push(...el2);
    } catch(e) {
      console.log(`  Fallback error: ${e.message}`);
    }
  }

  if (elements.length === 0) return null;

  // Score each candidate
  const scored = elements.map(el => {
    const bounds = el.bounds;
    const bboxArea = bounds
      ? bboxAreaKm2(bounds.minlat, bounds.minlon, bounds.maxlat, bounds.maxlon)
      : 0;
    const diff = city.exp > 0 ? Math.abs(bboxArea - city.exp) / city.exp : 1;
    const al = parseInt(el.tags?.admin_level || '0');
    // Prefer admin_level=6 (MC level), penalize 5 (district)
    const levelScore = al === 6 ? 0 : al === 5 ? 0.2 : 0.5;
    const score = diff + levelScore;
    return { el, bboxArea, diff, score, al };
  }).sort((a, b) => a.score - b.score);

  for (const { el, bboxArea, diff, score, al } of scored.slice(0, 5)) {
    console.log(`    rel/${el.id} admin_level=${al} name="${el.tags?.name}" bbox_area=${bboxArea.toFixed(0)}km² diff=${(diff*100).toFixed(0)}% score=${score.toFixed(2)}`);
  }

  const best = scored[0];
  if (!best) return null;

  // Reject if area is wildly different (>400% off)
  if (best.diff > 4.0) {
    console.log(`  ✗ Best match still too far from expected (${(best.diff*100).toFixed(0)}% off)`);
    return null;
  }

  console.log(`  → Best: rel/${best.el.id} admin_level=${best.al} name="${best.el.tags?.name}" area≈${best.bboxArea.toFixed(0)}km²`);
  return {
    rel_id: best.el.id,
    tags: best.el.tags,
    bounds: best.el.bounds,
    bboxArea: best.bboxArea,
    admin_level: best.al,
  };
}

async function downloadPolygon(cityId, relId) {
  // Try polygons.openstreetmap.fr first (fast, clean GeoJSON)
  const tryPolygonsFr = () => new Promise((resolve, reject) => {
    const url = `https://polygons.openstreetmap.fr/get_geojson.py?id=${relId}&params=0`;
    const u = new URL(url);
    const options = {
      hostname: u.hostname, path: u.pathname + u.search, method: 'GET',
      headers: { 'User-Agent': 'ResilioCity-BoundaryAudit/4.0' }
    };
    const req = https.request(options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve({ redirect: res.headers.location });
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(data);
          resolve({ data: j });
        } catch(e) {
          reject(new Error('parse error'));
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(25000, () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });

  try {
    console.log(`  Fetching polygon from polygons.openstreetmap.fr...`);
    const res = await tryPolygonsFr();
    if (res.data && (res.data.type === 'Polygon' || res.data.type === 'MultiPolygon')) {
      return res.data;
    }
  } catch(e) {
    console.log(`  polygons.fr error: ${e.message}`);
  }

  // Fallback: Overpass geom
  console.log(`  Fallback: Overpass geom for rel/${relId}...`);
  try {
    const q = `[out:json][timeout:90]; relation(${relId}); out geom;`;
    const result = await overpassPost(q);
    const el = result.elements?.[0];
    if (!el || !el.members) return null;

    const geom = buildGeomFromRelation(el);
    return geom;
  } catch(e) {
    console.log(`  Overpass geom error: ${e.message}`);
    return null;
  }
}

function buildGeomFromRelation(el) {
  const outerWays = (el.members || [])
    .filter(m => m.type === 'way' && (m.role === 'outer' || m.role === ''))
    .filter(m => m.geometry && m.geometry.length >= 2)
    .map(m => m.geometry.map(p => [p.lon, p.lat]));

  if (outerWays.length === 0) return null;

  const rings = assembleRings(outerWays);
  if (rings.length === 0) return null;

  const closedRings = rings
    .map(r => {
      if (r.length < 3) return null;
      const c = [...r];
      const f = c[0], l = c[c.length - 1];
      if (Math.abs(f[0] - l[0]) > 1e-7 || Math.abs(f[1] - l[1]) > 1e-7) c.push([...f]);
      return c;
    })
    .filter(r => r && r.length >= 4);

  if (closedRings.length === 0) return null;
  if (closedRings.length === 1) return { type: 'Polygon', coordinates: closedRings };
  return { type: 'MultiPolygon', coordinates: closedRings.map(r => [r]) };
}

function assembleRings(segs) {
  const used = new Array(segs.length).fill(false);
  const rings = [];

  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    used[s] = true;
    const ring = [...segs[s]];

    let safety = segs.length;
    while (safety-- > 0) {
      const last = ring[ring.length - 1];
      const first = ring[0];
      if (ring.length > 3 && Math.abs(last[0] - first[0]) < 1e-6 && Math.abs(last[1] - first[1]) < 1e-6) break;

      let found = false;
      for (let i = 0; i < segs.length; i++) {
        if (used[i]) continue;
        const seg = segs[i];
        const sf = seg[0], sl = seg[seg.length - 1];
        if (Math.abs(last[0] - sf[0]) < 1e-6 && Math.abs(last[1] - sf[1]) < 1e-6) {
          ring.push(...seg.slice(1));
          used[i] = true;
          found = true;
          break;
        }
        if (Math.abs(last[0] - sl[0]) < 1e-6 && Math.abs(last[1] - sl[1]) < 1e-6) {
          ring.push(...[...seg].reverse().slice(1));
          used[i] = true;
          found = true;
          break;
        }
      }
      if (!found) break;
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}

async function main() {
  const report = {};

  for (const city of CITIES) {
    console.log(`\n=== ${city.id.toUpperCase()} (${city.name}, exp ~${city.exp}km²) ===`);

    const best = await findBestRelation(city);
    if (!best) {
      console.log(`  ✗ No suitable relation found`);
      report[city.id] = { status: 'NOT_FOUND' };
      await new Promise(r => setTimeout(r, 2000));
      continue;
    }

    await new Promise(r => setTimeout(r, 1500));

    const geom = await downloadPolygon(city.id, best.rel_id);
    if (!geom) {
      console.log(`  ✗ Could not download polygon`);
      report[city.id] = { status: 'POLYGON_FAILED', rel_id: best.rel_id, name: best.tags?.name };
      await new Promise(r => setTimeout(r, 2000));
      continue;
    }

    const outPath = path.join(POLY_DIR, `${city.id}.json`);
    fs.writeFileSync(outPath, JSON.stringify(geom));
    const sizekb = (fs.statSync(outPath).size / 1024).toFixed(1);

    report[city.id] = {
      status: 'SUCCESS',
      rel_id: best.rel_id,
      osm_name: best.tags?.name,
      admin_level: best.admin_level,
      geom_type: geom.type,
      bbox_area_km2: best.bboxArea.toFixed(1),
      expected_km2: city.exp,
      file_size_kb: sizekb,
    };
    console.log(`  ✓ SAVED: ${city.id}.json (${sizekb}kb, ${geom.type})`);

    await new Promise(r => setTimeout(r, 2500));
  }

  console.log('\n\n=== FINAL REPORT ===');
  let ok = 0, fail = 0;
  for (const [id, r] of Object.entries(report)) {
    if (r.status === 'SUCCESS') {
      ok++;
      console.log(`✓ ${id}: rel/${r.rel_id} "${r.osm_name}" al=${r.admin_level} area≈${r.bbox_area_km2}km² (exp=${r.expected_km2})`);
    } else {
      fail++;
      console.log(`✗ ${id}: ${r.status}${r.rel_id ? ' rel/'+r.rel_id : ''}`);
    }
  }
  console.log(`\nResult: ${ok} found, ${fail} failed (out of ${CITIES.length})`);
  fs.writeFileSync('boundary_search_final.json', JSON.stringify(report, null, 2));
  console.log('Report: boundary_search_final.json');
}

main().catch(console.error);
