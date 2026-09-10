/**
 * STAGE 9.1 — PRECISE RELATION LOOKUP
 * 
 * Strategy: For each city, search ALL admin boundaries by NAME within the city's 
 * known bounding box. Pick the one whose actual area is closest to expected area.
 * 
 * This avoids the problem of Nominatim returning district/taluka boundaries.
 * Uses overpass.kumi.systems as the Overpass endpoint.
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const POLY_DIR = path.join(__dirname, 'municipal_polygons_cache');

// Each entry: rough bbox for searching, center, expected municipal area
const CITIES = [
  { id: 'thiruvananthapuram', name: 'Thiruvananthapuram', bbox: [8.40, 76.85, 8.65, 77.10], exp: 214 },
  { id: 'pune',               name: 'Pune',               bbox: [18.40, 73.70, 18.70, 74.10], exp: 331 },
  { id: 'nashik',             name: 'Nashik',             bbox: [19.85, 73.65, 20.20, 73.95], exp: 259 },
  { id: 'tirupati',           name: 'Tirupati',           bbox: [13.55, 79.35, 13.75, 79.55], exp: 148 },
  { id: 'rajkot',             name: 'Rajkot',             bbox: [22.20, 70.70, 22.42, 70.95], exp: 170 },
  { id: 'ahmedabad',          name: 'Ahmedabad',          bbox: [22.90, 72.45, 23.15, 72.70], exp: 464 },
  { id: 'prayagraj',          name: 'Prayagraj',          bbox: [25.35, 81.75, 25.55, 82.05], exp: 70  },
  { id: 'ranchi',             name: 'Ranchi',             bbox: [23.25, 85.24, 23.45, 85.40], exp: 175 },
  { id: 'gwalior',            name: 'Gwalior',            bbox: [26.13, 78.10, 26.28, 78.28], exp: 289 },
  { id: 'surat',              name: 'Surat',              bbox: [21.05, 72.72, 21.30, 72.95], exp: 326 },
  { id: 'hubli',              name: 'Hubballi',           bbox: [15.28, 75.06, 15.44, 75.22], exp: 202 },
  { id: 'vadodara',           name: 'Vadodara',           bbox: [22.22, 73.10, 22.40, 73.30], exp: 204 },
  { id: 'agra',               name: 'Agra',               bbox: [27.05, 77.92, 27.28, 78.13], exp: 188 },
  { id: 'indore',             name: 'Indore',             bbox: [22.60, 75.78, 22.82, 76.00], exp: 302 },
  { id: 'ludhiana',           name: 'Ludhiana',           bbox: [30.82, 75.77, 30.97, 76.02], exp: 310 },
  { id: 'dehradun',           name: 'Dehradun',           bbox: [30.23, 77.95, 30.44, 78.18], exp: 300 },
  { id: 'thrissur',           name: 'Thrissur',           bbox: [10.48, 76.18, 10.56, 76.28], exp: 102 },
  { id: 'raipur',             name: 'Raipur',             bbox: [21.16, 81.55, 21.34, 81.73], exp: 167 },
  { id: 'bhopal',             name: 'Bhopal',             bbox: [23.13, 77.30, 23.35, 77.55], exp: 285 },
  { id: 'amritsar',           name: 'Amritsar',           bbox: [31.59, 74.83, 31.70, 75.02], exp: 152 },
  { id: 'meerut',             name: 'Meerut',             bbox: [28.93, 77.62, 29.05, 77.78], exp: 142 },
  { id: 'lucknow',            name: 'Lucknow',            bbox: [26.72, 80.85, 26.98, 81.12], exp: 349 },
  { id: 'kozhikode',          name: 'Kozhikode',          bbox: [11.20, 75.75, 11.32, 75.87], exp: 118 },
  { id: 'varanasi',           name: 'Varanasi',           bbox: [25.26, 82.92, 25.40, 83.08], exp: 110 },
  { id: 'mangaluru',          name: 'Mangaluru',          bbox: [12.78, 74.77, 12.97, 74.97], exp: 132 },
];

function overpassPost(query) {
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
    req.setTimeout(45000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body); req.end();
  });
}

function bboxArea(minlat, minlon, maxlat, maxlon) {
  const latKm = (maxlat - minlat) * 111;
  const lonKm = (maxlon - minlon) * 111 * Math.cos(((maxlat + minlat) / 2) * Math.PI / 180);
  return latKm * lonKm;
}

function polygonsFr(relId) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'polygons.openstreetmap.fr',
      path: `/get_geojson.py?id=${relId}&params=0`,
      method: 'GET',
      headers: { 'User-Agent': 'ResilioCity/4.0' }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { reject(new Error('parse')); }
      });
    });
    req.on('error', reject);
    req.setTimeout(25000, () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

function buildGeomFromRelation(el) {
  const outerWays = (el.members || [])
    .filter(m => m.type === 'way' && (m.role === 'outer' || m.role === ''))
    .filter(m => m.geometry && m.geometry.length >= 2)
    .map(m => m.geometry.map(p => [p.lon, p.lat]));
  if (!outerWays.length) return null;

  const used = new Array(outerWays.length).fill(false);
  const rings = [];
  for (let s = 0; s < outerWays.length; s++) {
    if (used[s]) continue;
    used[s] = true;
    const ring = [...outerWays[s]];
    let n = outerWays.length + 5;
    while (n-- > 0) {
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
  if (!closedRings.length) return null;
  if (closedRings.length === 1) return { type: 'Polygon', coordinates: closedRings };
  return { type: 'MultiPolygon', coordinates: closedRings.map(r => [r]) };
}

async function findAndDownload(city) {
  // Search for ALL boundary relations whose bounding box overlaps the city's search bbox
  const [south, west, north, east] = city.bbox;
  
  // Query: all admin_level 5,6,7 boundaries that overlap our bbox + match city name
  const query = `
[out:json][timeout:30];
(
  relation["boundary"="administrative"]["admin_level"~"^[567]$"]
    ["name"~"${city.name}","i"]
    (${south},${west},${north},${east});
);
out tags bb;`;

  let elements = [];
  try {
    const result = await overpassPost(query);
    elements = result.elements || [];
    console.log(`  Found ${elements.length} admin boundaries named ~"${city.name}"`);
  } catch(e) {
    console.log(`  Query error: ${e.message}`);
    return null;
  }

  if (elements.length === 0) {
    // Broader: any admin boundary whose bbox contains city center
    const clat = (south + north) / 2, clon = (west + east) / 2;
    const q2 = `
[out:json][timeout:30];
is_in(${clat},${clon})->.a;
relation(pivot.a)["boundary"="administrative"]["admin_level"~"^[567]$"];
out tags bb;`;
    try {
      const r2 = await overpassPost(q2);
      elements = r2.elements || [];
      console.log(`  is_in fallback: ${elements.length} admin boundaries at center`);
    } catch(e) {
      console.log(`  is_in error: ${e.message}`);
      return null;
    }
  }

  if (elements.length === 0) return null;

  // Score by area match
  const scored = elements.map(el => {
    const b = el.bounds;
    const area = b ? bboxArea(b.minlat, b.minlon, b.maxlat, b.maxlon) : 0;
    const diff = Math.abs(area - city.exp) / city.exp;
    const al = parseInt(el.tags?.admin_level || '0');
    // Slight preference for admin_level 6 (ULB) over 5 (district) or 7 (ward)
    const alPenalty = al === 6 ? 0 : al === 7 ? 0.1 : al === 5 ? 0.2 : 0.5;
    return { el, area, diff, score: diff + alPenalty, al };
  }).sort((a, b) => a.score - b.score);

  for (const { el, area, diff, al } of scored.slice(0, 5)) {
    const tag = el.tags || {};
    console.log(`    rel/${el.id} al=${al} name="${tag.name}" area≈${area.toFixed(0)}km² diff=${(diff*100).toFixed(0)}%`);
  }

  const best = scored[0];
  if (!best) return null;

  // Reject if area is more than 400% off
  if (best.diff > 4.0) {
    console.log(`  ✗ All candidates too far from expected area (best ${(best.diff*100).toFixed(0)}% off)`);
    return null;
  }

  const relId = best.el.id;
  const osmName = best.el.tags?.name || '';
  console.log(`  → Selected rel/${relId} al=${best.al} name="${osmName}" area≈${best.area.toFixed(0)}km²`);

  await new Promise(r => setTimeout(r, 800));

  // Download polygon from polygons.openstreetmap.fr
  let geom = null;
  try {
    geom = await polygonsFr(relId);
    if (geom && geom.type === 'GeometryCollection' && geom.geometries) {
      geom = geom.geometries.reduce((a, b) =>
        JSON.stringify(a?.coordinates||[]).length >= JSON.stringify(b?.coordinates||[]).length ? a : b
      );
    }
    if (!(geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon'))) {
      geom = null;
    }
    if (geom) console.log(`  Downloaded from polygons.fr`);
  } catch(e) {
    console.log(`  polygons.fr error: ${e.message}`);
  }

  // Fallback: Overpass geom
  if (!geom) {
    try {
      console.log(`  Trying Overpass geom...`);
      const r = await overpassPost(`[out:json][timeout:90]; relation(${relId}); out geom;`);
      const el = r.elements?.[0];
      if (el) geom = buildGeomFromRelation(el);
    } catch(e) {
      console.log(`  Overpass geom error: ${e.message}`);
    }
  }

  if (!geom) {
    console.log(`  ✗ Could not obtain polygon`);
    return null;
  }

  const outPath = path.join(POLY_DIR, `${city.id}.json`);
  const geomStr = JSON.stringify(geom);
  fs.writeFileSync(outPath, geomStr);

  const coords = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
  const lons = coords.map(c => c[0]);
  const lats = coords.map(c => c[1]);
  const actualArea = bboxArea(Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons));
  const sizekb = (geomStr.length/1024).toFixed(1);

  console.log(`  ✓ SAVED: ${city.id}.json (${sizekb}kb, ${geom.type})`);
  console.log(`    Bbox: lon[${Math.min(...lons).toFixed(4)},${Math.max(...lons).toFixed(4)}] lat[${Math.min(...lats).toFixed(4)},${Math.max(...lats).toFixed(4)}] area≈${actualArea.toFixed(0)}km²`);

  return { status: 'SUCCESS', rel_id: relId, osm_name: osmName, admin_level: best.al, area: actualArea, size_kb: sizekb };
}

async function main() {
  const report = {};
  for (const city of CITIES) {
    console.log(`\n=== ${city.id.toUpperCase()} (exp ~${city.exp}km²) ===`);
    try {
      const result = await findAndDownload(city);
      report[city.id] = result || { status: 'NOT_FOUND' };
    } catch(e) {
      console.log(`  FATAL: ${e.message}`);
      report[city.id] = { status: 'ERROR', error: e.message };
    }
    await new Promise(r => setTimeout(r, 2000));
  }

  console.log('\n\n=== FINAL REPORT ===');
  let ok = 0, fail = 0;
  for (const [id, r] of Object.entries(report)) {
    if (r?.status === 'SUCCESS') {
      ok++;
      console.log(`✓ ${id}: rel/${r.rel_id} "${r.osm_name}" al=${r.admin_level} area≈${r.area?.toFixed(0)}km²`);
    } else {
      fail++;
      console.log(`✗ ${id}: ${r?.status || 'UNKNOWN'}`);
    }
  }
  console.log(`\n${ok} succeeded, ${fail} failed`);
  fs.writeFileSync('boundary_final_report.json', JSON.stringify(report, null, 2));
}

main().catch(console.error);
