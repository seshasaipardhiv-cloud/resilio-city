import type {profile} from './roadStudy.ts';
export type RoadSamples=ReturnType<typeof profile>;
export type Station={x:number;z:number;nx:number;nz:number;d:number;hit:boolean;depth:number};
export const layers=[
  {name:'Surface',color:'#515f66',mm:50},
  {name:'Base',color:'#97a9ad',mm:150},
  {name:'Subbase',color:'#d6ad76',mm:200},
  {name:'Subgrade',color:'#935c43',mm:300}
];
export function sectionSize(p:any){
  const count=Number(p?.lanes),width=Number(p?.width_m??p?.width);
  const lanes=Number.isInteger(count)&&count>0&&count<=12?count:null;
  const recorded=Number.isFinite(width)&&width>1&&width<=70;
  return {lanes,width:recorded?width:3.5*(lanes??2),recorded};
}

// Plan geometry follows a moving window on the clipped alignment. Grade and
// subsurface geometry are deliberately schematic without a construction survey.
export function stations(samples:RoadSamples,position:number,span=36){
  const total=samples.at(-1)?.d??0;
  if(total<=0)return [];
  const lo=Math.max(0,Math.min(position-span/2,total-span)),hi=Math.min(total,lo+span);
  const start=samples[0].point,cos=Math.cos(start[1]*Math.PI/180);
  const count=Math.max(2,Math.ceil((hi-lo)/.5));
  let j=1;
  const line=Array.from({length:count+1},(_,k)=>{
    const d=lo+(hi-lo)*k/count;
    while(j<samples.length-1&&samples[j].d<d)j++;
    const a=samples[j-1],b=samples[j],t=Math.min(1,Math.max(0,(d-a.d)/(b.d-a.d||1)));
    const nearest=t<.5?a:b;
    return {d,x:((a.point[0]-start[0])*(1-t)+(b.point[0]-start[0])*t)*111195*cos,
      z:((start[1]-a.point[1])*(1-t)+(start[1]-b.point[1])*t)*111195,
      hit:nearest.hit,depth:Math.max(0,(nearest.v??0)/1000)};
  });
  const mid=line[Math.floor(count/2)];
  const angle=Math.atan2(line[count].z-line[0].z,line[count].x-line[0].x);
  const c=Math.cos(angle),s=Math.sin(angle);
  return line.map((p,i):Station=>{
    const a=line[Math.max(i-1,0)],b=line[Math.min(count,i+1)];
    const theta=Math.atan2(b.z-a.z,b.x-a.x)-angle;
    return {...p,x:(p.x-mid.x)*c+(p.z-mid.z)*s,z:(p.z-mid.z)*c-(p.x-mid.x)*s,
      nx:-Math.sin(theta),nz:Math.cos(theta)};
  });
}

// Each strip has four longitudinal faces and two end caps. The same station
// normals position lane paint, layer seams and the surface water envelope.
export function strip(path:Station[],left:number,right:number,top:number|((p:Station)=>number),bottom:number){
  const xyz:number[]=[],triangles:number[]=[];
  function quad(a:number,b:number,c:number,d:number){triangles.push(a,b,c,a,c,d);}
  for(const [i,p] of path.entries()){
    const y=typeof top==='number'?top:top(p);
    for(const [offset,height] of [[left,y],[right,y],[right,bottom],[left,bottom]])
      xyz.push(p.x+offset*p.nx,height,p.z+offset*p.nz);
    if(i===0)continue;
    const k=4*(i-1);
    for(let face=0;face<4;face++){
      const f=k+face,g=k+(face+1)%4;
      quad(f,g,g+4,f+4);
    }
  }
  if(path.length>1){const end=4*(path.length-1);quad(3,2,1,0);quad(end,end+1,end+2,end+3);}
  return {xyz,triangles};
}

// Solve perspective bounds in camera space for both the joined and separated slabs.
// Reserve space for the side controls and the distance label.
export function fitSection(path:Station[],width:number,aspect:number){
  const norm=Math.hypot(.61,.63,1),dx=.61/norm,dy=.63/norm,dz=1/norm;
  const rightX=1/Math.hypot(.61,1),rightZ=-.61*rightX;
  const tangent=Math.tan(Math.PI/10);
  let needed=8;
  for(const p of path)for(const side of [-width/2,width/2]){
    const x=p.x+p.nx*side,z=p.z+p.nz*side;
    for(const y of [-3.1,3.1]){
      const sx=x*rightX+z*rightZ;
      const sy=x*dy*rightZ+y*(dz*rightX-dx*rightZ)-z*dy*rightX;
      const near=x*dx+y*dy+z*dz;
      needed=Math.max(needed,near+Math.abs(sx)/(.83*aspect*tangent),near+Math.abs(sy)/(.83*tangent));
    }
  }
  return needed;
}
