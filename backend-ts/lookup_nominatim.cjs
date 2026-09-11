/**
 * Quick Nominatim lookup to find correct OSM relation IDs for Indian Municipal Corporations
 * Queries Nominatim with municipal corporation search terms
 * Filters for admin_level 5/6/7 administrative boundaries only
 */
const https = require('https');

function nominatimSearch(q) {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({
      q,
      format: 'json',
      limit: '5',
      addressdetails: '1',
      extratags: '1',
      countrycodes: 'in'
    });
    const options = {
      hostname: 'nominatim.openstreetmap.org',
      path: `/search?${params}`,
      method: 'GET',
      headers: { 'User-Agent': 'ResilioCity-BoundaryAudit/4.0' }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch(e) { reject(new Error('parse error: ' + data.substring(0, 100))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

const CITIES = [
  'Thiruvananthapuram Municipal Corporation',
  'Pune Municipal Corporation',
  'Nashik Municipal Corporation',
  'Tirupati Municipal Corporation',
  'Rajkot Municipal Corporation',
  'Ahmedabad Municipal Corporation',
  'Prayagraj Municipal Corporation',
  'Prayagraj Nagar Nigam',
  'Ranchi Municipal Corporation',
  'Gwalior Nagar Nigam',
  'Surat Municipal Corporation',
  'Hubballi-Dharwad Municipal Corporation',
  'Vadodara Municipal Corporation',
  'Agra Nagar Nigam',
  'Indore Municipal Corporation',
  'Municipal Corporation Ludhiana',
  'Dehradun Municipal Corporation',
  'Thrissur Municipal Corporation',
  'Raipur Municipal Corporation',
  'Bhopal Municipal Corporation',
  'Bhopal Nagar Nigam',
  'Municipal Corporation Amritsar',
  'Meerut Nagar Nigam',
  'Lucknow Nagar Nigam',
  'Kozhikode Municipal Corporation',
  'Varanasi Nagar Nigam',
];

async function main() {
  for (const q of CITIES) {
    try {
      const results = await nominatimSearch(q);
      const admin = results.filter(r => r.osm_type === 'relation' && 
        ['administrative', 'boundary'].includes(r.class));
      
      if (admin.length > 0) {
        const r = admin[0];
        console.log(`✓ "${q}"`);
        console.log(`  rel/${r.osm_id} type=${r.type} class=${r.class} admin_level=${r.extratags?.admin_level || 'n/a'}`);
        console.log(`  display: ${r.display_name?.substring(0, 80)}`);
        console.log(`  bbox: [${r.boundingbox?.join(', ')}]`);
      } else if (results.length > 0) {
        const r = results[0];
        console.log(`~ "${q}" → non-relation result: osm_type=${r.osm_type} class=${r.class}`);
        console.log(`  display: ${r.display_name?.substring(0, 80)}`);
      } else {
        console.log(`✗ "${q}" → No results`);
      }
    } catch(e) {
      console.log(`✗ "${q}" → Error: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 1200));
  }
}

main().catch(console.error);
