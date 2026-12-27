// Run on a connected machine. Uses the same grid, decoder and screen as the browser.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import PNG from '../frontend/node_modules/png-js/lib/png-js.js';
import {fetchGrid} from '../frontend/src/utils/terrainGrid.ts';
import {assess,packRoads,methods} from '../backend-ts/engine/terrain_screen.ts';
import {prepareMunicipal} from '../backend-ts/engine/municipal_roads.ts';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../backend-ts/',import.meta.url));
const read=file=>fs.readFileSync(root+file);
const args=process.argv.slice(2);
const files=fs.readdirSync(root+'city_display_snapshots').filter(f=>f.endsWith('.geojson.gz')&&
  !/^(synthetic_|hypothetical_)/.test(f)&&(!args.length||args.includes(f.split('.')[0])));
assert.ok(files.length,'No matching cities');
async function tile(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(14000)});
  assert.ok(response.ok,'HTTP '+response.status);
  const image=new PNG(Buffer.from(await response.arrayBuffer()));
  assert.equal(image.width,256);assert.equal(image.height,256);
  return new Promise(resolve=>image.decode(resolve));
}
async function check(file){
  const city=file.split('.')[0];
  const polygon=JSON.parse(read('municipal_polygons_cache/'+city+'.json'));
  const points=polygon.coordinates.flat(polygon.type==='Polygon'?1:2);
  let l=180,b=90,r=-180,t=-90;
  for(const [x,y] of points){l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y);}
  const field=await fetchGrid([l,b,r,t],tile);
  const meta=prepareMunicipal(root+'city_display_snapshots/'+file);
  const roads=packRoads(JSON.parse(gunzipSync(read('.cache/municipal/'+file))).features);
  const input={rain:175,cn:85,drain:8,hours:6,friction:32,saturation:.5,magnitude:6,depth:12,
    lon:(l+r)/2,lat:(b+t)/2,radius:30,temperature:42,solar:850,albedo:.14};
  const unknown=roads.structures.reduce((a,v)=>a+v,0);
  for(const [hazard,method] of Object.entries(methods)){
    const s={...input,hazard,wind:hazard==='Heatwave'?12:130,threshold:method.limit};
    const a=assess(field,roads,s);
    assert.equal(a.count,meta.displayed);
    assert.equal(a.unknown,['Flood','Heatwave','Landslide'].includes(hazard)?unknown:0,city+' incomplete terrain');
    if(hazard==='Flood')assert.equal(assess(field,roads,{...s,rain:0}).flagged,0);
    console.log(JSON.stringify({city,hazard,segments:a.count,flagged:a.flagged,unknown:a.unknown,low:a.min,high:a.max,cell:a.cell}));
  }
}
let passed=0;
for(const file of files){
  try{await check(file);passed++;}
  catch(e){
    const reason=e.cause?.cause?.code??e.cause?.message??e.message;
    console.error(file,reason);
    if(['ENOTFOUND','EAI_AGAIN','ENETUNREACH','EACCES'].includes(reason))break;
  }
  global.gc?.();
}
console.log('Live DEM checks passed',passed,'of',files.length);
if(passed!==files.length)process.exitCode=1;

