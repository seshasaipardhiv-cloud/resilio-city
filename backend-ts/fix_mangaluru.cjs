/**
 * Download authoritative Mangaluru City Corporation (MCC) boundary
 * OSM relation 2278082 = Mangaluru City Corporation admin_level=6
 */
const https = require('https');
const fs = require('fs');
const path = require('path');

const POLY_DIR = path.join(__dirname, 'municipal_polygons_cache');

function overpassPost(query) {
  return new Promise((resolve, reject) => {
    const body = `data=${encodeURIComponent(query)}`;
    const options = {
      hostname: 'overpass-api.de', path: '/api/interpreter', method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'ResilioCity-BoundaryAudit/4.0'
      }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch(e) { reject(new Error('parse')); } });
    });
    req.on('error', reject);
    req.setTimeout(60000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body); req.end();
  });
}

async function tryPolygonsFr(relId) {
  return new Promise((resolve, reject) => {
    const url = `https://polygons.openstreetmap.fr/get_geojson.py?id=${relId}&params=0`;
    const u = new URL(url);
    const req = https.request({ hostname: u.hostname, path: u.pathname + u.search,
      headers: { 'User-Agent': 'ResilioCity/4.0' } }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { reject(new Error('parse')); } });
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
  if (outerWays.length === 0) return null;
  const segs = outerWays;
  const used = new Array(segs.length).fill(false);
  const rings = [];
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    used[s] = true;
    const ring = [...segs[s]];
    let safety = segs.length;
    while (safety-- > 0) {
      const last = ring[ring.length - 1]; const first = ring[0];
      if (ring.length > 3 && Math.abs(last[0]-first[0]) < 1e-6 && Math.abs(last[1]-first[1]) < 1e-6) break;
      let found = false;
      for (let i = 0; i < segs.length; i++) {
        if (used[i]) continue;
        const seg = segs[i]; const sf = seg[0]; const sl = seg[seg.length-1];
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

async function main() {
  const relId = 2278082;
  
  // First verify metadata
  console.log(`Verifying rel/${relId} (Mangaluru)...`);
  const metaResult = await overpassPost(`[out:json][timeout:20]; relation(${relId}); out tags bb;`);
  const el = metaResult.elements?.[0];
  if (!el) { console.log('NOT FOUND'); return; }
  
  console.log(`name: "${el.tags?.name}"`);
  console.log(`admin_level: ${el.tags?.admin_level}`);
  console.log(`boundary: ${el.tags?.boundary}`);
  if (el.bounds) {
    const b = el.bounds;
    const latKm = (b.maxlat-b.minlat)*111;
    const lonKm = (b.maxlon-b.minlon)*111*Math.cos(((b.maxlat+b.minlat)/2)*Math.PI/180);
    console.log(`bbox area: ~${(latKm*lonKm).toFixed(0)}km² (ref: 132-135km²)`);
    console.log(`bbox: [${b.minlat.toFixed(4)}, ${b.minlon.toFixed(4)}, ${b.maxlat.toFixed(4)}, ${b.maxlon.toFixed(4)}]`);
  }
  
  if (el.tags?.boundary !== 'administrative') {
    console.log('NOT AN ADMINISTRATIVE BOUNDARY - WRONG RELATION');
    return;
  }
  
  // Try polygons.fr
  let geom = null;
  try {
    geom = await tryPolygonsFr(relId);
    if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
      console.log('✓ Got polygon from polygons.openstreetmap.fr');
    } else {
      geom = null;
    }
  } catch(e) {
    console.log(`polygons.fr failed: ${e.message}`);
  }
  
  if (!geom) {
    // Fallback: Overpass geom
    console.log('Fetching from Overpass geom...');
    const r = await overpassPost(`[out:json][timeout:90]; relation(${relId}); out geom;`);
    const e2 = r.elements?.[0];
    geom = e2 ? buildGeomFromRelation(e2) : null;
  }
  
  if (!geom) { console.log('FAILED to get geometry'); return; }
  
  const outPath = path.join(POLY_DIR, 'mangaluru.json');
  const geomStr = JSON.stringify(geom);
  fs.writeFileSync(outPath, geomStr);
  console.log(`✓ Saved: mangaluru.json (${(geomStr.length/1024).toFixed(1)}kb, ${geom.type})`);
  
  // Quick coord check
  const coords = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
  const lons = coords.map(c=>c[0]);
  const lats = coords.map(c=>c[1]);
  console.log(`Coords: lon ${Math.min(...lons).toFixed(4)} → ${Math.max(...lons).toFixed(4)}, lat ${Math.min(...lats).toFixed(4)} → ${Math.max(...lats).toFixed(4)}`);
}

main().catch(console.error);
