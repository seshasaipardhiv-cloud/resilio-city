// Independent vertical ray check of every displayed vertex and segment midpoint.
// Run after generating the municipal previews with npm --prefix frontend run build.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const root=new URL('../backend-ts/',import.meta.url);
const read=file=>fs.readFileSync(new URL(file,root));
function checker(geometry) {
  const polys=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  const columns=new Map(), col=x=>Math.floor(x*5000);
  polys.forEach((rings,idx)=>{
    for(const ring of rings) for(let k=1;k<=ring.length;k++){
      const [x,y]=ring[k-1], [u,v]=ring[k%ring.length];
      if(x===u && y===v) continue;
      for(let j=col(Math.min(x,u)-1e-10);j<=col(Math.max(x,u)+1e-10);j++){
        if(!columns.has(j))columns.set(j,[]);
        columns.get(j).push({x,y,u,v,idx});
      }
    }
  });
  const counts=new Int32Array(polys.length);
  return (a,b)=>{
    counts.fill(0);
    for(const {x,y,u,v,idx} of columns.get(col(a))??[]){
      if(a<Math.min(x,u)-1e-10||a>Math.max(x,u)+1e-10)continue;
      if(b>=Math.min(y,v)-1e-10 && b<=Math.max(y,v)+1e-10 &&
         Math.abs((a-x)*(v-y)-(b-y)*(u-x))<=1e-10*(Math.abs(u-x)+Math.abs(v-y)))return true;
      if((x>a)!==(u>a) && y+(a-x)*(v-y)/(u-x)>b)counts[idx]^=1;
    }
    return counts.includes(1);
  };
}
let reference=0,cities=0,segments=0,checks=0,failures=0,source=0,clipped=0,outside=0,invalid=0;
for(const file of fs.readdirSync(new URL('city_display_snapshots/',root))){
  if(!file.endsWith('.geojson.gz')||/^(synthetic_|hypothetical_)/.test(file))continue;
  const id=file.split('.')[0];
  const inside=checker(JSON.parse(read('municipal_polygons_cache/'+id+'.json')));
  const {municipal:m,features}=JSON.parse(gunzipSync(read('.cache/municipal/'+file)));
  const ids=new Set();
  assert.equal(m.displayed,features.length);
  cities++; source+=m.source; clipped+=m.clipped; outside+=m.outside; invalid+=m.invalid;
  const before=failures;
  const test=(x,y)=>{
    checks++;
    if(!inside(x,y)){
      if(failures-before<2)console.log(id,x,y);
      failures++;
    }
  };
  for(const f of features){
    assert(!ids.has(f.properties.id)); ids.add(f.properties.id);
    const coords=f.geometry.coordinates;
    assert(coords.length>=2);
    let prev;
    for(const pt of coords){
      test(...pt);
      if(prev)test((prev[0]+pt[0])/2,(prev[1]+pt[1])/2);
      prev=pt;
    }
    segments++;
  }
  const fileURL=new URL('../frontend/public/streets/'+id+'.json',root);
  if(fs.existsSync(fileURL)){
    for(const {path} of JSON.parse(fs.readFileSync(fileURL)).roads){
      reference++;
      for(let i=0;i<path.length;i++){
        test(...path[i]);
        if(i)test((path[i][0]+path[i-1][0])/2,(path[i][1]+path[i-1][1])/2);
      }
    }
  }
  console.log(id,features.length,failures-before);
}
console.log(JSON.stringify({cities,source,clipped,outside,invalid,segments,reference,checks,failures}));
assert.equal(failures,0);
assert(cities>0);
