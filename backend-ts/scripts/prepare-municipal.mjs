import { prepareMunicipal } from '../engine/municipal_roads.ts';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir=new URL('../city_display_snapshots/',import.meta.url);
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.geojson.gz')) continue;
  const meta=prepareMunicipal(fileURLToPath(new URL(file,dir)));
  if (meta) console.log(file.split('.')[0],meta.source,meta.invalid,meta.outside,meta.clipped,meta.displayed);
}
