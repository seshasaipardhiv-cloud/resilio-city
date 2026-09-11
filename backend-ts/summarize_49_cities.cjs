const { CityRegistry } = require('./engine/city_registry.js');

const cities = CityRegistry.getAllCities();
console.log('TOTAL CITIES:', cities.length);

const counts = {
  VERIFIED: 0,
  ACCEPTABLE: 0,
  PARTIAL: 0,
  REVIEW_REQUIRED: 0,
  INVALID: 0,
};

cities.forEach((c, idx) => {
  counts[c.status] = (counts[c.status] || 0) + 1;
  console.log(`${idx + 1}. [${c.status}] ${c.display_name} (${c.city_id})`);
  console.log(`   Official Municipality: ${c.municipality_name} [${c.municipality_type}]`);
  console.log(`   Source: ${c.boundary_source} (ID: ${c.boundary_source_id})`);
  console.log(`   Admin Level: ${c.admin_level}`);
  console.log(`   Area: ${c.boundary_area} km²`);
  console.log(`   BBox: [${c.boundary_bbox.join(', ')}]`);
  console.log(`   Status: ${c.status}`);
  console.log('------------------------------------------------------------');
});

console.log('\nSUMMARY BREAKDOWN:');
console.log(counts);
