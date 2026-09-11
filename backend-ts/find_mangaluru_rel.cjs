const https = require('https');

const query = `[out:json][timeout:25];
relation["boundary"="administrative"](12.75,74.75,13.05,75.00);
out tags;`;

const req = https.get('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(query), {
  headers: { 'User-Agent': 'ResilioCity/4.0' }
}, res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => {
    try {
      const data = JSON.parse(d);
      console.log('Found relations:', data.elements.length);
      data.elements.forEach(e => {
        console.log(`Relation ${e.id}: ${e.tags.name || e.tags['name:en']} (admin_level: ${e.tags.admin_level}, type: ${e.tags.boundary})`);
      });
    } catch (err) {
      console.error('Parse error:', err);
    }
  });
});
req.on('error', console.error);
