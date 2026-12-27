// Deterministic exposure screening, not a damage predictor. See TERRAIN-METHODS.md.
export type Field={width:number;height:number;west:number;north:number;zoom:number;cell:number;z:Float32Array};
export type Scenario={
  hazard:string; rain:number; hours:number; cn:number; drain:number; saturation:number; friction:number;
  magnitude:number; lon:number; lat:number; depth:number; wind:number; radius:number;
  temperature:number; solar:number; albedo:number; threshold:number;
  burst?:number; cohesion?:number; soilDepth?:number; shade?:number;
  weakGain?:number; strongGain?:number; heading?:number; translation?:number; aspect?:number
};
export type PackedRoads={xy:Float64Array;offsets:Uint32Array;structures:Uint8Array};
export type Assessment={
  value:Float32Array;low:Float32Array;high:Float32Array;steep:Float32Array;
  metric?:Float32Array;count:number;flagged:number;unknown:number;max:number;min:number;
  classes:Uint8Array;scenario:Scenario;cell:number;runoff:number
};
export const methods:Record<string,{unit:string;label:string;limit:number;description:string;paper:string;url:string}>={
  Flood:{unit:'mm',label:'Peak surface water',limit:100,
    description:'Rainfall excess moves downhill across an elevation grid. Drainage is capacity limited per pass. Burst shifts runoff to the first quarter. No river, sewer, tide or bridge-deck model.',
    paper:'Drainage sensitivity',url:'https://doi.org/10.1016/j.uclim.2025.102724'},
  Landslide:{unit:'FS',label:'Lowest stability factor',limit:1,
    description:'Infinite slope including effective soil and root cohesion with uniform soil weight and water table. Lower factors indicate less stability. No runout or local soil survey.',
    paper:'Soil depth',url:'https://doi.org/10.3390/app15020936'},
  Earthquake:{unit:'g',label:'Scenario site PGA',limit:0.1,
    description:'Raghukanth and Iyengar, stable peninsular India. Outside that region this is an extrapolation. Site gains are assumptions. No local soil calibration.',
    paper:'Site effects',url:'https://doi.org/10.1016/j.soildyn.2024.109120'},
  Cyclone:{unit:'km/h',label:'Local wind',limit:90,
    description:'Holland envelope with tapered storm motion. No gusts, shelter, surge or structural damage.',
    paper:'Wind asymmetry',url:'https://doi.org/10.1029/2025GL116600'},
  Heatwave:{unit:'°C',label:'Surface equilibrium',limit:55,
    description:'Dry, partially shaded surface energy balance. Air temperature is specified at mean grid height. No thermal storage, measured shade or material failure.',
    paper:'Pavement field study',url:'https://www.sciencedirect.com/science/article/pii/S0360132326002891'},
  Wildfire:{unit:'km',label:'Ellipse-equivalent radius',limit:1,
    description:'Intersection with a user-defined oriented elliptical footprint. No spread prediction without fuel, moisture and wind fields.',
    paper:'Fire boundaries',url:'https://doi.org/10.3390/rs17162824'}
};
export function packRoads(features:any[]):PackedRoads{
  const offsets=new Uint32Array(features.length+1),structures=new Uint8Array(features.length);
  let n=0;
  features.forEach((f,i)=>{
    const path=f.geometry?.coordinates??f.polyline,p=f.properties??f;
    if(!Array.isArray(path)||path.length<2)throw Error('Road geometry missing');
    n+=path.length;
    offsets[i+1]=n;
    const tags=p.tags??p;
    const positive=(v:unknown)=>v!=null&&v!==false&&v!==0&&!['no','false','0',''].includes(String(v).toLowerCase());
    structures[i]=positive(p.is_bridge)||positive(p.is_tunnel)||positive(tags.bridge)||positive(tags.tunnel)||
      ['flyover','bridge_deck','tunnel'].includes(p.type)?1:0;
  });
  const xy=new Float64Array(2*n);
  let j=0;
  for(const f of features)for(const [x,y] of f.geometry?.coordinates??f.polyline){xy[j++]=x;xy[j++]=y;}
  return {xy,offsets,structures};
}
export function runoffMm(rain:number,cn:number){
  const retention=25400/cn-254;
  return rain<=0.2*retention?0:(rain-0.2*retention)**2/(rain+0.8*retention);
}
export const floodSpeed=(mm:number)=>mm>=300?0:Math.max(0,0.0009*mm*mm-0.5529*mm+86.9448);
const rad=Math.PI/180;
export function pixel(lon:number,lat:number,zoom:number){
  const size=256*2**zoom;
  return [(lon+180)*size/360,(1-Math.asinh(Math.tan(lat*rad))/Math.PI)*size/2] as const;
}

// D8-based storage redistribution. Water moves only downhill on the current
// free surface. Pairwise transfers conserve water except at drained/open cells.
// Iterations are routing passes, not calibrated hydraulic time steps.
export function ponding(grid:Field,s:Scenario){
  const {width:w,height:h,z}=grid,n=z.length;
  const water=new Float32Array(n),peak=new Float32Array(n),change=new Float32Array(n);
  const outgoing=runoffMm(s.rain,s.cn);
  if(outgoing<=0)return peak;
  const steps=48, supply=outgoing/(1000*steps), drain=s.drain*s.hours/(1000*steps);
  const offsets=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
  for(let step=0;step<steps;step++){
    change.fill(0);
    // Move a fraction of storm excess to the first quarter, preserving total input.
    const pulse=supply*(1+(s.burst??0)*(step<steps/4?3:-1));
    for(let i=0;i<n;i++)water[i]=Math.max(0,water[i]!+pulse-drain);
    for(let y=1;y<h-1;y++)for(let i=y*w+1,end=(y+1)*w-1;i<end;i++){
      let steepest=0,target=i,drop=0;
      const level=z[i]!+water[i]!;
      for(let k=0;k<8;k++){
        const j=i+offsets[k]!,dh=level-(z[j]!+water[j]!);
        const gradient=(k===0||k===2||k===5||k===7)?dh*Math.SQRT1_2:dh;
        if(gradient>steepest){steepest=gradient;target=j;drop=dh;}
      }
      if(target!==i){
        const volume=Math.min(water[i]!,drop/9);
        change[i]=change[i]!-volume;
        change[target]=change[target]!+volume;
      }
    }
    for(let i=0;i<n;i++){
      water[i]=water[i]!+change[i]!;
      if(water[i]!>peak[i]!)peak[i]=water[i]!;
    }
    for(let i=0;i<w;i++){water[i]=0;water[n-i-1]=0;}
    for(let i=0;i<n;i+=w){water[i]=0;water[i+w-1]=0;}
  }
  return peak;
}
function pavement(temp:number,s:Scenario){
  const T=temp+273.15;
  let surface=T;
  for(let k=0;k<6;k++){
    const h=5.7+3.8*s.wind/3.6;
    const flux=(1-s.albedo)*(1-(s.shade??0))*s.solar+0.95*5.670374419e-8*((T-10)**4-surface**4)-h*(surface-T);
    surface+=flux/(h+4*0.95*5.670374419e-8*surface**3);
  }
  return surface-273.15;
}
export function assess(grid:Field,roads:PackedRoads,s:Scenario,includeGrid=false):Assessment{
  const {width:w,height:h,z,cell}=grid;
  if(z.length!==w*h||w<3||h<3||!Number.isFinite(cell)||cell<=0||!methods[s.hazard]||
     !Object.values(s).every(v=>typeof v==='string'||Number.isFinite(v)))throw Error('Invalid terrain or scenario');
  const {xy,offsets,structures}=roads,n=offsets.length-1;
  const metric=new Float32Array(w*h).fill(NaN),gradient=new Float32Array(w*h);
  const flood=s.hazard==='Flood',slide=s.hazard==='Landslide',fire=s.hazard==='Wildfire';
  const storage=flood?ponding(grid,s):null;
  let sum=0,valid=0;
  for(const el of z)if(Number.isFinite(el)){sum+=el;valid++;}
  if(!valid)throw Error('No elevation coverage');
  const avg=sum/valid;
  const [cx,cy]=pixel(s.lon,s.lat,grid.zoom);
  const dx=1000/cell;
  const angle=(s.heading??0)*rad,sin=Math.sin(angle),cos=Math.cos(angle);
  if((s.soilDepth??1)<=0||(s.cohesion??0)<0||(s.aspect??1)<1||(s.burst??0)<0||(s.burst??0)>1||
     (s.shade??0)<0||(s.shade??0)>1||(s.weakGain??1)<=0||(s.strongGain??1)<=0||
     (s.translation??0)<0||s.threshold<=0)throw Error('Invalid exposure parameters');
  const friction=Math.tan(s.friction*rad)*(1-9.81/18*s.saturation);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,e=z[i]!;
    const grade=Math.hypot(z[i+1]!-z[i-1]!,z[i+w]!-z[i-w]!)/(2*cell);
    if(!Number.isFinite(e+grade))continue;
    gradient[i]=Math.atan(grade)/rad;
    if(flood)metric[i]=1000*storage![i]!;
    else if(slide)metric[i]=grade===0?Infinity:friction/grade+
      (s.cohesion??0)*(1+grade*grade)/(18*(s.soilDepth??1)*grade);
    else if(s.hazard==='Heatwave')metric[i]=pavement(s.temperature-0.0065*(e-avg),s);
    else {
      const east=(grid.west+x+0.5-cx)/dx,north=(cy-grid.north-y-0.5)/dx;
      const r=Math.hypot(east,north);
      if(s.hazard==='Earthquake'){
        const d=Math.hypot(r,s.depth),dm=s.magnitude-6;
        const rock=Math.exp(1.6858+0.9241*dm-0.076*dm*dm-Math.log(d)-0.0057*d);
        // User-specified site response at 0.05 and 0.4 g, interpolated in log intensity.
        const blend=Math.max(0,Math.min(1,Math.log(rock/.05)/Math.log(8)));
        metric[i]=rock*((s.weakGain??1)*(1-blend)+(s.strongGain??1)*blend);
      }else if(s.hazard==='Cyclone'){
        const ratio=(s.radius/Math.max(0.001,r))**1.5;
        const envelope=Math.sqrt(ratio*Math.exp(1-ratio));
        const rot=s.wind*envelope, drift=(s.translation??0)*envelope;
        // Tangential wind plus tapered translation. Coordinates are east/north in km.
        const spin=s.lat<0?-1:1;
        metric[i]=r===0?0:Math.hypot(-spin*rot*north/r+drift*sin,spin*rot*east/r+drift*cos);
      }else if(fire)metric[i]=Math.hypot(east*sin+north*cos,(east*cos-north*sin)*(s.aspect??1));
    }
  }
  const empty=()=>new Float32Array(n).fill(NaN);
  const value=empty(),low=empty(),high=empty(),steep=empty(),classes=new Uint8Array(n);
  let flagged=0,unknown=0,min=Infinity,max=-Infinity;
  const smaller=slide||fire;
  for(let i=0;i<n;i++){
    let v=smaller?Infinity:-Infinity,lo=Infinity,hi=-Infinity,steepest=0,missing=false;
    let px=0,py=0;
    for(let j=offsets[i]!;j<offsets[i+1]!;j++){
      const pt=pixel(xy[2*j]!,xy[2*j+1]!,grid.zoom);
      const x=pt[0]-grid.west,y=pt[1]-grid.north;
      const steps=j===offsets[i]?1:Math.max(1,Math.ceil(Math.hypot(x-px,y-py)*2));
      if(!Number.isFinite(steps)||steps>2*(w+h)){missing=true;break;}
      for(let k=1;k<=steps;k++){
        const a=Math.floor(px+(x-px)*k/steps),b=Math.floor(py+(y-py)*k/steps);
        const id=b*w+a,m=metric[id]!;
        if(a<1||a>=w-1||b<1||b>=h-1||Number.isNaN(m)){missing=true;continue;}
        lo=Math.min(lo,z[id]!);hi=Math.max(hi,z[id]!);steepest=Math.max(steepest,gradient[id]!);
        v=smaller?Math.min(v,m):Math.max(v,m);
      }
      px=x;py=y;
    }
    if(missing||lo>hi||((flood||slide||s.hazard==='Heatwave')&&structures[i])){unknown++;continue;}
    value[i]=v;low[i]=lo;high[i]=hi;steep[i]=steepest;
    min=Math.min(min,lo);max=Math.max(max,hi);
    const hit=smaller?v<=s.threshold:v>=s.threshold;
    classes[i]=hit?2:1;
    if(hit)flagged++;
  }
  return {...(includeGrid?{metric}:{}),value,low,high,steep,classes,count:n,flagged,unknown,min,max,scenario:s,cell,runoff:flood?runoffMm(s.rain,s.cn):0};
}
