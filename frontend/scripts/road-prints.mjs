import { fileURLToPath } from 'node:url';
// Build cartographic thumbnails from snapshot coordinates, without online tiles.
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const source = new URL('../../backend-ts/city_display_snapshots/', import.meta.url);
const target = new URL('../public/networks/', import.meta.url);
const packages = new URL('../../backend-ts/city_packages/', import.meta.url);
if (!existsSync(source)) process.exit(0);
const {prepareMunicipal}=await import('../../backend-ts/engine/municipal_roads.ts');
mkdirSync(target,{recursive:true});
const counts={};
let count=0;
for (const file of readdirSync(source)) {
  if(!file.endsWith('.geojson.gz') || /^(synthetic_|hypothetical_)/.test(file)) continue;
  const id=file.split('.')[0], input=new URL('../.cache/municipal/'+file,source), out=new URL(id+'.svg',target);
  const {source:original,displayed}=prepareMunicipal(fileURLToPath(new URL(file,source)));
  counts[id]={original,displayed};
  const info=new URL(id+'/city_package.json',packages);
  if (existsSync(out) && statSync(out).mtimeMs > Math.max(statSync(input).mtimeMs,statSync(new URL(import.meta.url)).mtimeMs,existsSync(info)?statSync(info).mtimeMs:0)) continue;
  const {features}=JSON.parse(gunzipSync(readFileSync(input)).toString());
  if (!features?.length) continue;
  const groups=[[],[],[],[]];
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for (const {geometry,properties:p} of features) {
    if (geometry?.type!=='LineString'||geometry.coordinates.length<2) continue;
    const h=p.highway_class||p.highway||'';
    const level=/motorway|trunk|primary/.test(h)?3:/secondary/.test(h)?2:/tertiary/.test(h)?1:0;
    groups[level].push(geometry.coordinates);
    for(const [lon,lat] of geometry.coordinates) {
      left=Math.min(left,lon);right=Math.max(right,lon);top=Math.max(top,lat);bottom=Math.min(bottom,lat);
    }
  }
  const k=Math.cos((top+bottom)*Math.PI/360);
  const scale=Math.min(820/((right-left)*k),610/(top-bottom));
  if (!Number.isFinite(scale)) continue;
  const x0=(left+right)/2, y0=(top+bottom)/2;
  const lines=groups.map((roads,i)=>{
    let path='';
    for (const pts of roads) {
      let last='',d='';
      for(const [x,y] of pts) {
        const s=Math.round(450+(x-x0)*scale*k)+','+Math.round(330+(y0-y)*scale);
        if(s!==last) d+=(d?' ':'M')+s;
        last=s;
      }
      if(d.includes(' '))path+=d;
    }
    return '<path stroke="'+['#427365','#73a887','#97bfa8','#d0fb77'][i]+'" stroke-width="'+[1.4,1.9,2.35,3.8][i]+'" d="'+path+'"/>';
  }).join('');
  writeFileSync(out,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 660" fill="none" stroke-linejoin="round" stroke-linecap="round">'+lines+'</svg>');
  count++;
}
console.log('Updated '+count+' network previews.');

writeFileSync(new URL('segment-counts.json',target),JSON.stringify(counts));
