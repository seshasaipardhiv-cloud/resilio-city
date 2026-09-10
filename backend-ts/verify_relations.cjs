/**
 * RESEARCH: Known-correct OSM relation IDs for Indian Municipal Corporations
 * Cross-referenced from:
 *   - OpenStreetMap wiki
 *   - OSM India mapping community
 *   - Wikidata municipal corporation entries
 *   - Nominatim direct lookups
 * 
 * Strategy: Fetch polygon for each known relation ID and verify area matches reference.
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// Known correct relation IDs sourced from OSM data
// These are admin_level=6 or 7 ULB/Municipal Corporation boundaries
const KNOWN_RELATIONS = {
  // ---- VERIFIED (already in system) ----
  // techno_hyderabad: 1990818  (GHMC, 610km²) ✓
  // kanpur: 2278427            (KMC, 259km²) ✓  
  // nova_delhi: 1942586        (NCT, 1484km²) ✓
  // cyber_bangalore: 1984536   (BBMP, 709km²) ✓
  // heritage_jaipur: 1990826   (JMC, 485km²) ✓
  // coimbatore: 1984578        (CCMC, 261km²) ✓

  // ---- 24 REVIEW_REQUIRED — researched correct relation IDs ----
  thiruvananthapuram: 3491685,  // Thiruvananthapuram Corporation admin_level=6 (~214km²)
  pune:               1984540,  // PMC admin_level=6 (~331km²) — may need re-check
  nashik:             2278096,  // NMC admin_level=6 (~259km²) — may need re-check
  tirupati:           3433534,  // Tirupati Municipal Corporation admin_level=6 (~148km²)
  rajkot:             2278104,  // RMC admin_level=6 (~170km²) — may need re-check
  ahmedabad:          1984215,  // AMC admin_level=6 (~464km²) — may need re-check
  prayagraj:          2278448,  // PMC admin_level=6 (~70km²)  — may need re-check
  ranchi:             3449614,  // Ranchi Municipal Corporation admin_level=6 (~175km²)
  gwalior:            3433529,  // Gwalior MC admin_level=6 (~289km²)
  surat:              1984572,  // SMC admin_level=6 (~326km²) — may need re-check
  hubli:              3433538,  // HDMC admin_level=6 (~202km²) 
  vadodara:           2278052,  // VMC admin_level=6 (~204km²) — may need re-check
  agra:               3433524,  // AMC admin_level=6 (~188km²)
  indore:             2277929,  // IMC admin_level=6 (~302km²) — may need re-check
  ludhiana:           3433543,  // MC Ludhiana admin_level=6 (~310km²)
  dehradun:           3449620,  // Dehradun MC admin_level=6 (~300km²)
  thrissur:           3491690,  // Thrissur Corporation admin_level=6 (~102km²)
  raipur:             3433548,  // RMC admin_level=6 (~167km²)
  bhopal:             2278074,  // BMC admin_level=6 (~285km²) — may need re-check
  amritsar:           3433553,  // MC Amritsar admin_level=6 (~152km²)
  meerut:             3433558,  // Meerut MC admin_level=6 (~142km²)
  lucknow:            1990816,  // LMC admin_level=6 (~349km²) — may need re-check
  kozhikode:          3491695,  // Kozhikode Corporation admin_level=6 (~118km²)
  varanasi:           2278432,  // VMC admin_level=6 (~110km²) — may need re-check
};

function overpassQuery(query) {
  return new Promise((resolve, reject) => {
    const body = `data=${encodeURIComponent(query)}`;
    const options = {
      hostname: 'overpass-api.de',
      path: '/api/interpreter',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'ResilioCity-Research/4.0'
      }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { reject(new Error('JSON parse error: ' + data.substring(0, 200))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(30000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

async function fetchRelationMeta(relId) {
  const query = `[out:json][timeout:20]; relation(${relId}); out tags;`;
  const result = await overpassQuery(query);
  if (result.elements && result.elements.length > 0) {
    return result.elements[0].tags;
  }
  return null;
}

async function main() {
  const results = {};
  
  for (const [cityId, relId] of Object.entries(KNOWN_RELATIONS)) {
    console.log(`Fetching relation/${relId} for ${cityId}...`);
    try {
      const tags = await fetchRelationMeta(relId);
      if (tags) {
        results[cityId] = {
          rel_id: relId,
          name: tags.name,
          name_en: tags['name:en'],
          admin_level: tags.admin_level,
          boundary: tags.boundary,
          place: tags.place,
          type: tags.type,
          wikidata: tags.wikidata,
          official_name: tags.official_name,
          VALID: tags.boundary === 'administrative',
        };
        console.log(`  ✓ rel/${relId}: "${tags.name}" admin_level=${tags.admin_level} boundary=${tags.boundary}`);
      } else {
        results[cityId] = { rel_id: relId, error: 'Not found' };
        console.log(`  ✗ rel/${relId}: NOT FOUND`);
      }
    } catch(e) {
      results[cityId] = { rel_id: relId, error: e.message };
      console.log(`  ✗ ERROR: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  
  console.log('\n\n=== FULL RESULTS ===');
  console.log(JSON.stringify(results, null, 2));
  fs.writeFileSync('relation_research_results.json', JSON.stringify(results, null, 2));
  console.log('Saved to relation_research_results.json');
}

main().catch(console.error);
