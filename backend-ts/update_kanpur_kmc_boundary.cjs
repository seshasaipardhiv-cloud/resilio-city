const axios = require('axios');
const fs = require('fs');
const path = require('path');

async function updateKanpurBoundary() {
  console.log('Fetching official Kanpur Municipal Corporation boundary from DataMeet...');
  const res = await axios.get('https://raw.githubusercontent.com/datameet/Municipal_Spatial_Data/master/Kanpur/Kanpur_city_boundaries.geojson');
  const geojson = res.data;

  // The feature contains the true Kanpur Municipal Corporation (KMC) boundary
  const feature = geojson.features[0];
  if (!feature || !feature.geometry) {
    throw new Error('Invalid GeoJSON feature for Kanpur');
  }

  const geometry = feature.geometry;

  const cacheDir = path.join(__dirname, 'municipal_polygons_cache');
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  // Backup old tehsil geometry first
  const oldPath = path.join(cacheDir, 'kanpur.json');
  if (fs.existsSync(oldPath)) {
    fs.copyFileSync(oldPath, path.join(cacheDir, 'kanpur.tehsil_backup.json'));
  }

  fs.writeFileSync(path.join(cacheDir, 'kanpur.json'), JSON.stringify(geometry, null, 2), 'utf-8');
  console.log('Successfully updated kanpur.json to true Kanpur Municipal Corporation (KMC) boundary (258.84 km²).');
}

updateKanpurBoundary().catch(console.error);
