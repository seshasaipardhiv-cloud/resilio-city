// Deterministic exposure screening, not a damage predictor. See TERRAIN-METHODS.md.
export type Field={width:number;height:number;west:number;north:number;zoom:number;cell:number;z:Float32Array};
export type Scenario={
  hazard:string; rain:number; hours:number; cn:number; drain:number; saturation:number; friction:number;
  magnitude:number; lon:number; lat:number; depth:number; wind:number; radius:number;
  temperature:number; solar:number; albedo:number; threshold:number
};
export type PackedRoads={xy:Float64Array;offsets:Uint32Array;structures:Uint8Array};
export type Assessment={
  value:Float32Array;low:Float32Array;high:Float32Array;steep:Float32Array;
  count:number;flagged:number;unknown:number;max:number;min:number;
  classes:Uint8Array;scenario:Scenario;cell:number;runoff:number
};
export const methods:Record<string,{unit:string;label:string;limit:number;description:string;paper:string;url:string}>={
  Flood:{unit:'mm',label:'Peak surface water',limit:100,
    description:'Rainfall excess moves downhill across an elevation grid. Local drainage is assumed uniform. No river, sewer, tide or bridge-deck model.',
    paper:'Pregnolato et al. (2017)',url:'https://doi.org/10.1016/j.trd.2017.06.020'},
  Landslide:{unit:'FS',label:'Lowest stability factor',limit:1,
    description:'Cohesionless infinite slope with uniform soil weight and water table. Lower factors indicate less stability. No runout or local soil survey.',
    paper:'Infinite slope analysis',url:'https://wsdot.wa.gov/publications/manuals/fulltext/M46-03/Chapter7.pdf'},
  Earthquake:{unit:'g',label:'Median bedrock PGA',limit:0.1,
    description:'Raghukanth and Iyengar, stable peninsular India. Outside that region this is an extrapolation. No site amplification or damage inference.',
    paper:'Raghukanth & Iyengar (2007)',url:'https://docs.openquake.org/oq-engine/3.16/reference/_modules/openquake/hazardlib/gsim/raghukanth_iyengar_2007.html'},
  Cyclone:{unit:'km/h',label:'Peak radial wind',limit:90,
    description:'Symmetric Holland-type wind envelope with shape 1.5. No gusts, shelter, surge, storm motion or structural damage.',
    paper:'Holland (1980)',url:'https://journals.ametsoc.org/abstract/journals/mwre/108/8/1520-0493_1980_108_1212_aamotw_2_0_co_2.xml'},
  Heatwave:{unit:'°C',label:'Surface equilibrium',limit:55,
    description:'Dry, unshaded surface energy balance. Air temperature is specified at mean grid height. No thermal storage, measured shade or material failure.',
    paper:'Road surface energy balance',url:'https://www.sciencedirect.com/science/article/pii/S1877705812018656'},
  Wildfire:{unit:'km',label:'Distance to fire centre',limit:1,
    description:'Intersection with a user-defined circular fire footprint. No spread prediction without fuel, moisture and wind fields.',
    paper:'Spread model requirements',url:'https://research.fs.usda.gov/treesearch/32533'}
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
  const outgoing=runoffMm(s.rain,s.cn)-s.drain*s.hours;
  if(outgoing<=0)return peak;
  const steps=48, supply=outgoing/(1000*steps);
  const offsets=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
  for(let step=0;step<steps;step++){
    change.fill(0);
    for(let i=0;i<n;i++)water[i]=water[i]!+supply;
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
    const flux=(1-s.albedo)*s.solar+0.95*5.670374419e-8*((T-10)**4-surface**4)-h*(surface-T);
    surface+=flux/(h+4*0.95*5.670374419e-8*surface**3);
  }
  return surface-273.15;
}
export function assess(grid:Field,roads:PackedRoads,s:Scenario):Assessment{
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
  const friction=Math.tan(s.friction*rad)*(1-9.81/18*s.saturation);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,e=z[i]!;
    const grade=Math.hypot(z[i+1]!-z[i-1]!,z[i+w]!-z[i-w]!)/(2*cell);
    if(!Number.isFinite(e+grade))continue;
    gradient[i]=Math.atan(grade)/rad;
    if(flood)metric[i]=1000*storage![i]!;
    else if(slide)metric[i]=grade===0?Infinity:friction/grade;
    else if(s.hazard==='Heatwave')metric[i]=pavement(s.temperature-0.0065*(e-avg),s);
    else {
      const r=Math.hypot(grid.west+x+0.5-cx,grid.north+y+0.5-cy)/dx;
      if(s.hazard==='Earthquake'){
        const d=Math.hypot(r,s.depth),dm=s.magnitude-6;
        metric[i]=Math.exp(1.6858+0.9241*dm-0.076*dm*dm-Math.log(d)-0.0057*d);
      }else if(s.hazard==='Cyclone'){
        const ratio=(s.radius/Math.max(0.001,r))**1.5;
        metric[i]=s.wind*Math.sqrt(ratio*Math.exp(1-ratio));
      }else if(fire)metric[i]=r;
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
  return {value,low,high,steep,classes,count:n,flagged,unknown,min,max,scenario:s,cell,runoff:flood?runoffMm(s.rain,s.cn):0};
}
