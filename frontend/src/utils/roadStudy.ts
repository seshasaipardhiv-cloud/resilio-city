import {methods,pixel,type Assessment,type Field} from '../../../backend-ts/engine/terrain_screen.ts';
export type Point=[number,number];
type Road={geometry?:{coordinates:Point[]};properties:any};
type Color=[number,number,number,number];
export const roadPalette:Color[]=[[0,255,157,220],[120,255,80,230],[255,210,0,240],[255,100,30,245],[255,40,80,255],[220,20,60,255],[175,216,166,210]];
export const bands=['Excellent','Good','Moderate','Poor','Critical','Closed','Unscored'];
export function rciColor(rci:number,prob:number,closed?:boolean,blocked?:boolean):Color {
  if(closed||blocked)return roadPalette[5];
  if(prob>=.65||rci<=30)return roadPalette[4];
  if(prob>=.45||rci<=50)return roadPalette[3];
  if(prob>=.25||rci<=70)return roadPalette[2];
  return roadPalette[Number.isFinite(rci)?(rci<=85?1:0):6];
}
export function roadColor(p:any){
  const color=rciColor(Number.isFinite(p?.rci)?p.rci:NaN,p?.failure_probability,p?.is_closed,p?.is_blocked_by_debris);
  const model=p?.simulation;
  if(model&&color!==roadPalette[5]){
    const grade=model.pavement_hazard||model.thermal_risk==='PAVEMENT_HAZARD'?4:
      model.thermal_risk==='HIGH_THERMAL_RISK'||model.exposure_level==='PARTIALLY_AFFECTED'?3:
      model.is_affected?2:0;
    if(grade&&(color===roadPalette[6]||roadPalette.indexOf(color)<grade))return roadPalette[grade];
  }
  if(color!==roadPalette[6])return color;
  const roughness:Record<string,number>={excellent:0,good:1,intermediate:2,bad:3,very_bad:4,horrible:4,very_horrible:4,impassable:4};
  return roadPalette[roughness[p?.smoothness]??6];
}
export const lower=(h:string)=>h==='Wildfire'||h==='Landslide';
export function flagColor(value:number,a:Assessment){
  const {hazard,threshold}=a.scenario;
  const margin=(value/threshold-1)*(lower(hazard)?-1:1);
  return roadPalette[margin>=.5?4:3];
}
export function overlay(p:any,a:Assessment,i:number){
  if(p?.is_closed||p?.is_blocked_by_debris)return roadPalette[5];
  return a.classes[i]===2?flagColor(a.value[i],a):roadColor(p);
}
export const meaning:Record<string,[string,string]>={
  Flood:['Ponding can hide defects and saturate the base. Water depth is separate from pothole depth.','Check drains, scour and base saturation before resurfacing.'],
  Landslide:['Low stability can allow slope movement, debris and loss of shoulder support.','Survey cracks, slope drainage and debris with a geotechnical team.'],
  Earthquake:['Shaking can damage joints, supports and embankments. PGA alone cannot establish failure.','Inspect settlement, approaches and bridge joints.'],
  Cyclone:['Winds can bring down trees or poles and obstruct lanes.','Survey fallen trees, utility lines and access obstructions.'],
  Heatwave:['High surface temperature can increase rutting risk under heavy traffic.','Measure rut depth and check binder grade and axle loads.'],
  Wildfire:['The assumed footprint indicates possible contact with fire, smoke or debris.','Inspect barriers, signs, surface distress and visibility.']
};
export function nameOf(p:any){
  const candidates=[
    p?.official_name,
    p?.nat_name,
    p?.road_name,
    p?.name,
    p?.reg_name,
    p?.loc_name,
    p?.alt_name,
    p?.ref,
    p?.tags?.official_name,
    p?.tags?.name,
    p?.tags?.ref,
  ];
  for(const raw of candidates){
    const name=String(raw||'').trim();
    if(!name)continue;
    if(/^(unnamed|unknown|osm[_ -]edge|road segment|no name)\b/i.test(name))continue;
    if(name===p?.id||name===p?.highway)continue;
    if(/^(service|residential|tertiary|primary|secondary|unclassified|track|living_street)$/.test(name))continue;
    return name;
  }
  return '';
}

export function officialRefOf(p:any){
  const ref=String(p?.ref??p?.tags?.ref??'').trim();
  if(!ref)return '';
  const cls=/^NH[\s-]?\d/i.test(ref)?'National Highway':/^SH[\s-]?\d/i.test(ref)?'State Highway':/^MDR[\s-]?\d/i.test(ref)?'Major District Road':'Highway ref';
  return cls+' · '+ref;
}
const key=(v:Point)=>v[0].toFixed(6)+','+v[1].toFixed(6);
export function distance(a:Point,b:Point){
  const rad=Math.PI/180;
  return 12742000*Math.asin(Math.min(1,Math.hypot(Math.sin((b[1]-a[1])*rad/2),Math.sqrt(Math.cos(a[1]*rad)*Math.cos(b[1]*rad))*Math.sin((b[0]-a[0])*rad/2))));
}
export function lengthOf(path:Point[]){
  return path.reduce((m,p,j)=>j?m+distance(path[j-1],p):0,0);
}
type Part={path:Point[];i:number};
export function corridor(roads:Road[],selected:Road){
  const idx=roads.findIndex(r=>r.properties.id===selected.properties.id);
  const root=roads[idx]??selected;
  const name=nameOf(root.properties).normalize().toLowerCase();
  const parts:Part[]=[];
  if(!root.geometry?.coordinates?.length)return {parts,index:idx,forks:0};
  const ends=new Map<string,Part[]>(),seen=new Set([idx]);
  roads.forEach((road,i)=>{
    if(i===idx||!name||name!==nameOf(road.properties).normalize().toLowerCase())return;
    const path=road.geometry?.coordinates;
    if(!path||path.length<2)return;
    for(const point of [path[0],path[path.length-1]]){
      const k=key(point);
      if(!ends.has(k))ends.set(k,[]);
      ends.get(k)!.push({path,i});
    }
  });
  parts.push({path:root.geometry.coordinates,i:idx});
  let forks=0;
  for(const left of [false,true]){
    while(true){
      const line=left?parts[0].path:parts[parts.length-1].path;
      const node=key(left?line[0]:line[line.length-1]);
      const next=ends.get(node)?.filter(r=>!seen.has(r.i));
      if(!next?.length)break;
      // Never invent a continuation at a fork or join disconnected namesakes.
      if(next.length>1){forks++;break;}
      const {path,i}=next[0];
      seen.add(i);
      const piece={i,path:(key(path[0])===node)!==left?path:[...path].reverse()};
      if(left)parts.unshift(piece);else parts.push(piece);
    }
  }
  return {parts,index:idx,forks};
}
export function profile(parts:Part[],grid?:Field,a?:Assessment|null){
  const total=parts.reduce((m,p)=>m+lengthOf(p.path),0);
  const spacing=Math.max(2,total/1900);
  const samples:{point:Point;d:number;i:number;z:number|null;v:number|null;hit:boolean}[]=[];
  let d=0;
  for(const {path,i} of parts)for(let j=1;j<path.length;j++){
    const from=path[j-1],to=path[j],len=distance(from,to);
    const n=Math.max(1,Math.ceil(len/spacing));
    for(let k=j===1?0:1;k<=n;k++){
      const t=k/n,point:Point=[from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];
      let z:number|null=null,v:number|null=null;
      if(grid){
        const xy=pixel(...point,grid.zoom);
        const x=Math.floor(xy[0]-grid.west),y=Math.floor(xy[1]-grid.north);
        if(x>=0&&y>=0&&x<grid.width&&y<grid.height){
          const cell=y*grid.width+x;
          if(Number.isFinite(grid.z[cell]))z=grid.z[cell];
          const m=a?.metric?.[cell];
          if(a?.classes[i]&&m!=null&&!Number.isNaN(m))v=m;
        }
      }
      const hit=!!a&&v!=null&&(lower(a.scenario.hazard)?v<=a.scenario.threshold:v>=a.scenario.threshold);
      samples.push({point,d:d+len*t,i,z,v,hit});
    }
    d+=len;
  }
  return samples;
}
export const formatExposure=(v:number|null,a:Assessment)=>v==null?'Unavailable':!Number.isFinite(v)?'Flat ground':v.toFixed(a.scenario.hazard==='Earthquake'?3:2)+' '+methods[a.scenario.hazard].unit;
export function priorities(a:Assessment){
  const ids:number[]=[];
  for(let i=0;i<a.count;i++)if(a.classes[i]===2&&Number.isFinite(a.value[i]))ids.push(i);
  const sign=lower(a.scenario.hazard)?1:-1;
  return ids.sort((i,j)=>sign*(a.value[i]-a.value[j])||i-j);
}


export function riskText(value:unknown) {return typeof value==='number' && Number.isFinite(value) ? Math.round(value*100)+'%' : '—'}

export function compareScreens(before:Pick<Assessment,'classes'|'scenario'>,after:Assessment){
  if(before.scenario.hazard!==after.scenario.hazard||before.classes.length!==after.classes.length)return null;
  let added=0,removed=0,unknown=0,unchanged=0;
  const changed=Object.entries(after.scenario).filter(([k,v])=>before.scenario[k as keyof Assessment['scenario']]!==v)
    .map(([k,v])=>k+' '+before.scenario[k as keyof Assessment['scenario']]+' to '+v);
  for(let i=0;i<before.classes.length;i++){
    const prev=before.classes[i],now=after.classes[i];
    if(!prev||!now)unknown++;
    else if(prev===now)unchanged++;
    else if(now===2)added++;
    else removed++;
  }
  return {added,removed,unknown,unchanged,changed};
}

// Older endpoints return distinct result schemas. Only match by the source road ID.
export function scenarioUpdates(payload:any){
  if(Array.isArray(payload?.edge_updates)&&payload.edge_updates.length)return payload.edge_updates;
  const heat=payload?.heatwave_result?.road_impacts;
  if(Array.isArray(heat))return heat.filter(r=>r.road_id!=null).map(r=>({
    id:r.road_id,thermal_risk:r.thermal_risk,pavement_hazard:r.pavement_hazard,
    is_affected:!!r.pavement_hazard||['PAVEMENT_HAZARD','HIGH_THERMAL_RISK','HEAT_EXPOSED'].includes(r.thermal_risk),
    max_surface_temperature:r.max_surface_temperature,damage_type:r.thermal_risk
  }));
  const fire=payload?.wildfire_result?.affected_roads;
  if(Array.isArray(fire))return fire.filter(r=>r.road_id!=null).map(r=>({
    id:r.road_id,exposure_level:r.exposure_level,damage_type:r.exposure_level,
    is_affected:!!r.is_closed||['CLOSED','PARTIALLY_AFFECTED','AT_RISK'].includes(r.exposure_level),
    is_closed:!!r.is_closed||r.exposure_level==='CLOSED',wildfire_exposure:r
  }));
  return payload?.edge_updates??null;
}
