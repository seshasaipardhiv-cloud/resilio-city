export type Point=[number,number];
export type Kind='hospital'|'fire_station'|'police';
export type Facility={id:string;type:Kind;name:string;address:string;lon:number;lat:number;km:number};
export const kinds:Kind[]=['hospital','fire_station','police'];
export const labels={hospital:'Hospitals',fire_station:'Fire stations',police:'Police stations'};
const unnamed={hospital:'Unnamed hospital',fire_station:'Unnamed fire station',police:'Unnamed police station'};
const valid=(p:any):p is Point=>Array.isArray(p)&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&Number.isFinite(p[1])&&Math.abs(p[1])<=90;
export function distance(a:Point,b:Point){
  const r=Math.PI/180;
  const h=Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
// Snap a map click to the selected polyline. For list selections use half the arclength.
export function roadOrigin(f:any):Point|null{
  const p=f?.properties??{};
  const coords=f?.geometry?.coordinates??p.polyline;
  const line:Point[]=valid(coords)?[coords]:Array.isArray(coords)?coords.filter(valid):[];
  if(!line.length)return [[p.lon,p.lat],[p.center_lon,p.center_lat],[p.longitude,p.latitude]].find(valid) as Point??null;
  if(line.length===1)return line[0]!;
  const pick=f.selectedPosition;
  const length=line.map((pt,i)=>i?distance(line[i-1]!,pt):0);
  let remaining=length.reduce((a,b)=>a+b,0)/2;
  let closest=line[0]!,best=Infinity;
  for(let i=1;i<line.length;i++){
    const [x,y]=line[i-1]!,dx=line[i]![0]-x,dy=line[i]![1]-y;
    if(!valid(pick)){
      if(remaining<=length[i]!){const t=remaining/(length[i]||1);return [x+t*dx,y+t*dy];}
      remaining-=length[i]!;continue;
    }
    const c=Math.cos(y*Math.PI/180)**2;
    const t=Math.max(0,Math.min(1,((pick[0]-x)*dx*c+(pick[1]-y)*dy)/(dx*dx*c+dy*dy||1)));
    const pt:Point=[x+t*dx,y+t*dy],d=distance(pick,pt);
    if(d<best){best=d;closest=pt;}
  }
  return closest;
}
export function nearby(elements:any[],origin:Point,radius:number){
  const result:Facility[]=[],seen=new Set<string>();
  for(const f of elements){
    const t=f.tags??{},pt=f.center??f;
    const type:Kind=t.healthcare==='hospital'?'hospital':t.amenity;
    if(!kinds.includes(type)||!['way','node','relation'].includes(f.type)||!Number.isSafeInteger(f.id)||
       !valid([pt.lon,pt.lat])||t.disused==='yes'||t.abandoned==='yes'||t.construction==='yes')continue;
    const km=distance(origin,[pt.lon,pt.lat]),id=f.type+'/'+f.id;
    if(km>radius||seen.has(id))continue;
    seen.add(id);
    const name=t['name:en']||t.name||unnamed[type];
    const address=t['addr:full']||[t['addr:housenumber'],t['addr:street'],t['addr:suburb'],t['addr:city']].filter(Boolean).join(' ');
    result.push({id,type,name,address,km,lat:pt.lat,lon:pt.lon});
  }
  const unique:Facility[]=[];
  for(const f of result.sort((a,b)=>a.km-b.km||a.id.localeCompare(b.id))){
    if(f.name!==unnamed[f.type]&&unique.some(v=>v.type===f.type&&v.name.toLowerCase()===f.name.toLowerCase()&&
      distance([v.lon,v.lat],[f.lon,f.lat])<.075))continue;
    unique.push(f);
  }
  return unique;
}
export async function overpass(query:string,signal:AbortSignal,timeout=16000){
  const res=await fetch('https://overpass-api.de/api/interpreter',{
    method:'POST',body:new URLSearchParams({data:query}),referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)])
  });
  if(!res.ok)throw Error('OpenStreetMap request failed ('+res.status+')');
  const doc=await res.json();
  if(doc.remark||!Array.isArray(doc.elements))throw Error('Incomplete map data');
  return doc.elements as any[];
}
export async function fetchFacilities(origin:Point,radius:number,signal:AbortSignal){
  const [lon,lat]=origin.map(v=>v.toFixed(2));
  const circle='(around:'+(radius*1000+850)+','+lat+','+lon+')';
  return overpass('[out:json][timeout:15];(nwr["amenity"~"^(hospital|fire_station|police)$"]'+circle+';nwr["healthcare"="hospital"]'+circle+';);out center;',signal,22000);
}
