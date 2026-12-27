// Supplemental OpenStreetMap ways from the repository's July 2026 extracts.
// Run from frontend with "node scripts/reference-streets.mjs" after road-prints.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {municipalMask} from '../../backend-ts/engine/municipal_geometry.ts';
import {missingStreets} from '../src/utils/nearbyStreets.ts';
const repo=new URL('../../backend-ts/',import.meta.url);
const output=new URL('../public/streets/',import.meta.url);
const read=file=>fs.readFileSync(new URL(file,repo));
fs.mkdirSync(output,{recursive:true});

// Compare candidate midpoints against nearby spans, including differently
// sampled Overture geometry. Five metres suppresses small realignments.
function distinctSpans(candidates,roads){
  const cells=new Map();
  const cell=(x,y)=>Math.floor(x*2000)*1e6+Math.floor(y*2000);
  const samples=[];
  for(const {path} of candidates){
    const mids=[];
    for(let i=1;i<path.length;i++){
      const p=path[i-1],q=path[i];
      const x=(p[0]+q[0])/2,y=(p[1]+q[1])/2;
      const key=cell(x,y);
      if(!cells.has(key))cells.set(key,[]);
      const point={x,y,near:false};
      cells.get(key).push(point);
      mids.push(point);
    }
    samples.push(mids);
  }
  for(const f of roads){
    const coords=f.geometry.coordinates;
    for(let i=1;i<coords.length;i++){
      const [x,y]=coords[i-1],[u,v]=coords[i];
      const scale=Math.cos(y*Math.PI/180),dx=(u-x)*scale,dy=v-y;
      const pad=.00006;
      for(let a=Math.floor((Math.min(x,u)-pad)*2000);a<=Math.floor((Math.max(x,u)+pad)*2000);a++)
      for(let b=Math.floor((Math.min(y,v)-pad)*2000);b<=Math.floor((Math.max(y,v)+pad)*2000);b++){
        const group=cells.get(a*1e6+b);
        if(!group)continue;
        for(const pt of group){
          if(pt.near)continue;
          const px=(pt.x-x)*scale,py=pt.y-y;
          const t=Math.min(1,Math.max(0,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
          if(Math.hypot(px-t*dx,py-t*dy)*111195<=5)pt.near=true;
        }
      }
    }
  }
  const lines=[];
  candidates.forEach((road,n)=>{
    let run;
    samples[n].forEach((point,i)=>{
      if(point.near){run=null;return;}
      if(!run){run=[road.path[i]];lines.push({...road,path:run});}
      run.push(road.path[i+1]);
    });
  });
  return lines;
}

for (const id of ['coastal_mumbai','nova_delhi','techno_hyderabad','cyber_bangalore']){
  const source='osm_municipal_cache/'+id+'.json';
  if(!fs.existsSync(new URL(source,repo)))continue;
  const {elements,osm3s}=JSON.parse(read(source));
  const nodes=new Map(elements.filter(el=>el.type==='node').map(el=>[el.id,el]));
  const mask=municipalMask(JSON.parse(read('municipal_polygons_cache/'+id+'.json')));
  const {features}=JSON.parse(gunzipSync(read('.cache/municipal/'+id+'.geojson.gz')));
  const ways=elements.filter(el=>el.type==='way' && el.tags?.highway && el.tags.area!=='yes')
    .map(el=>({...el,geometry:el.nodes.map(n=>nodes.get(n))}));
  const roads=distinctSpans(missingStreets(ways,mask,features,[]),features);
  fs.writeFileSync(new URL(id+'.json',output),JSON.stringify({
    attribution:'OpenStreetMap contributors, ODbL 1.0',license:'https://www.openstreetmap.org/copyright',
    sourceDate:osm3s.timestamp_osm_base,roads
  }));
  console.log(id,roads.length);
}
