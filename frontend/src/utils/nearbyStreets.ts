import { municipalMask } from '../../../backend-ts/engine/municipal_geometry.ts';

type Point = [number, number];
export type Street = { name: string; highway?:string; smoothness?:string; surface?:string; path: Point[]; way: number; bridge?: boolean; tunnel?: boolean };
export type Mask = ReturnType<typeof municipalMask>;

export async function fetchStreets(lon:number, lat:number, signal:AbortSignal) {
  // Query one neighbourhood per explicit request. No account or simulation data.
  const dy=0.009, dx=dy/Math.cos(lat*Math.PI/180);
  const bbox=[lat-dy,lon-dx,lat+dy,lon+dx].map(v=>v.toFixed(6)).join(',');
  const data='[out:json][timeout:22];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(residential|service|living_street|unclassified|road|track)$"]["area"!="yes"]('+bbox+');out geom;';
  const response=await fetch('https://overpass-api.de/api/interpreter',{
    method:'POST',body:new URLSearchParams({data}),signal,referrerPolicy:'no-referrer',
  });
  if (!response.ok) throw new Error('Street lookup unavailable');
  const result=await response.json();
  if (result.remark || !Array.isArray(result.elements)) throw new Error('Incomplete street lookup');
  return result.elements;
}

// Deduplicate individual spans, not entire ways. A way may be present only in part.
export function missingStreets(elements:any[],mask:Mask,roads:any[],previous:Street[]) {
  const points=new Set<string>();
  const key=(p:Point)=>Math.round(p[0]*1e5)+','+Math.round(p[1]*1e5);
  const span=(p:Point,q:Point)=>{
    const a=key(p),b=key(q);
    return a<b?a+'|'+b:b+'|'+a;
  };
  const incoming:Street[]=[];
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const way of elements) {
    if(way.type!=='way'||!Array.isArray(way.geometry)||way.geometry.length<2) continue;
    const t=way.tags??{};
    if (['no','private'].includes(t.access)&&!['yes','designated'].includes(t.emergency))continue;
    if (t.highway==='track'&&t.tracktype&&!['grade1','grade2'].includes(t.tracktype)&&
        !['paved','asphalt','gravel','concrete'].includes(t.surface)&&!['yes','permissive'].includes(t.access))continue;
    const coords:Point[]=way.geometry.map((p:any)=>[p?.lon,p?.lat]);
    if(!coords.every(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])))continue;
    for(const path of mask.clip(coords).parts){
      for(const [x,y] of path){
        left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);
      }
      incoming.push({path,name:way.tags?.name||'Unnamed street',way:way.id,highway:t.highway,smoothness:t.smoothness,surface:t.surface,
        ...(t.bridge&&t.bridge!=='no'?{bridge:true}:{}),...(t.tunnel&&t.tunnel!=='no'?{tunnel:true}:{})});
    }
  }
  if(!incoming.length)return [];
  const record=(line:Point[])=>{
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i];
      if(x>=left-0.00002 && x<=right+0.00002 && y>=bottom-0.00002 && y<=top+0.00002)
        points.add(span(line[i-1],line[i]));
    }
  };
  for(const f of roads)record(f.geometry.coordinates);
  for(const f of previous)record(f.path);
  const added:Street[]=[];
  for(const way of incoming){
    let run:Point[]|undefined;
    for(let i=1;i<way.path.length;i++){
      const a=way.path[i-1], b=way.path[i], k=span(a,b);
      if(points.has(k)){run=undefined;continue;}
      points.add(k);
      if(!run){run=[a];added.push({...way,path:run});}
      run.push(b);
    }
  }
  return added;
}
