import {compareScreens} from '../utils/roadStudy';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Mountain, LocateFixed, Layers, ArrowUpRight} from 'lucide-react';
import {methods,packRoads,type Field,type Assessment,type Scenario} from '../../../backend-ts/engine/terrain_screen.ts';
import './ground.css';

type Step='loading'|'error'|'ready'|'calculating';
type Input=Exclude<keyof Scenario,'hazard'>;
const fields:Record<string,[Input,string,number,number,number][]>={
  Flood:[['burst','Early runoff share shifted',0,1,.05],['rain','Storm total · mm',0,2000,5],['hours','Duration · h',0.5,72,0.5],['cn','Curve number',30,100,1],['drain','Drainage · mm/h',0,100,1]],
  Landslide:[['cohesion','Total cohesion (kPa)',0,50,.5],['soilDepth','Soil depth (m)',.1,20,.1],['friction','Friction angle · °',15,50,1],['saturation','Saturated fraction',0,1,.05]],
  Earthquake:[['weakGain','Gain at 0.05 g',.2,5,.1],['strongGain','Gain at 0.4 g',.2,5,.1],['magnitude','Magnitude · Mw',4,8,.1],['depth','Focal depth · km',1,120,1]],
  Cyclone:[['translation','Motion (km/h)',0,80,1],['heading','Heading (deg true)',0,360,1],['wind','Peak wind · km/h',0,350,5],['radius','Peak radius · km',1,150,1]],
  Heatwave:[['shade','Shade fraction',0,1,.05],['temperature','Air · °C',0,60,.5],['solar','Sun · W/m²',0,1400,10],['albedo','Albedo',.03,.8,.01],['wind','Wind · km/h',0,120,1]],
  Wildfire:[['heading','Major axis (deg true)',0,360,1],['aspect','Length / width',1,10,.1]]
};
const limits:Record<string,[number,number,number]>={
  Flood:[1,1500,1],Landslide:[.1,5,.1],Earthquake:[.01,2,.01],Cyclone:[1,350,1],Heatwave:[15,100,1],Wildfire:[.05,80,.05]
};
export function useGroundStudy(cityId:string,paths:{path:[number,number][]}[],roads:any[],hazard:string){
  const worker=useRef<Worker|null>(null);
  const runId=useRef(0);
  const prior=useRef<Pick<Assessment,'classes'|'scenario'>|null>(null);
  const [comparison,compare]=useState<ReturnType<typeof compareScreens>>(null);
  const [attempt,retry]=useState(0);
  const [state,set]=useState<Step>('loading');
  const [message,note]=useState('Locating elevation tiles');
  const [dem,info]=useState<{cell:number;high:number;low:number;zoom:number;grid:Field}|null>(null);
  const [result,report]=useState<Assessment|null>(null);
  const [inspect,pick]=useState<number|null>(null);
  const [legacy,setLegacy]=useState(false);
  const bounds=useMemo(()=>{
    let west=180,east=-180,south=90,north=-90;
    for(const ring of paths)for(const [x,y] of ring.path){
      west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
    }
    return [west,south,east,north];
  },[paths]);
  const [west,south,east,north]=bounds;
  const [p,edit]=useState<Scenario>({hazard,burst:0,cohesion:0,soilDepth:1,shade:0,weakGain:1,strongGain:1,heading:0,translation:0,aspect:1,rain:175,cn:85,drain:8,hours:6,friction:32,saturation:.5,
    magnitude:6,depth:12,lon:0,lat:0,wind:130,radius:30,temperature:42,solar:850,albedo:.14,threshold:100});
  useEffect(()=>{
    report(null);pick(null);
    edit(prev=>({...prev,hazard,threshold:methods[hazard].limit,wind:hazard==='Heatwave'?12:130,
      lon:+((west+east)/2).toFixed(5),lat:+((south+north)/2).toFixed(5)}));
  },[hazard,west,south,east,north,cityId,legacy]);
  useEffect(()=>{
    if(!(east>west&&north>south))return;
    const w=new Worker(new URL('../utils/ground.worker.ts',import.meta.url),{type:'module'});
    worker.current=w;
    set('loading');note('Loading elevation');info(null);report(null);pick(null);
    w.onmessage=({data})=>{
      if(worker.current!==w)return;
      if(data.type==='progress')note('Elevation tiles '+data.done+' / '+data.total);
      if(data.type==='ready'){info(data);set('ready');}
      if(data.type==='result'){if(data.run===runId.current){
        const a:Assessment=data.result;
        compare(prior.current?compareScreens(prior.current,a):null);
        prior.current={classes:a.classes,scenario:a.scenario};
        report(a);
      }set('ready');}
      if(data.type==='error'){set('error');note(data.message);info(null);report(null);}
    };
    w.onerror=()=>{set('error');note('Could not load the terrain worker.');};
    w.postMessage({bounds:[west,south,east,north]});
    return ()=>{w.terminate();worker.current=null;};
  },[west,south,east,north,cityId,attempt]);

  const run=()=>{
    if(!worker.current||state!=='ready'||!roads.length)return;
    const payload=packRoads(roads);
    report(null);pick(null);set('calculating');
    worker.current.postMessage({run:++runId.current,scenario:p,roads:payload},[payload.xy.buffer,payload.offsets.buffer,payload.structures.buffer]);
  };
  useEffect(()=>{
    runId.current++;prior.current=null;compare(null);report(null);pick(null);
  },[roads,hazard,legacy,cityId,west,south,east,north,attempt]);
  const active=!legacy&&result?.scenario.hazard===hazard&&result?.count===roads.length?result:null;
  return {state,message,dem,comparison,legacy,setLegacy,p,edit,run,retry:()=>retry(a=>a+1),result:active,
    inspect,pick,clear:()=>{runId.current++;report(null);pick(null);}};
}
type Study=ReturnType<typeof useGroundStudy>;
export function GroundControls({study:g,center,disabled,onRun}:{study:Study;center:number[];disabled:boolean;onRun:()=>void}){
  const {p,dem,state}=g;
  const method=methods[p.hazard];
  const busy=state==='calculating';
  const update=(key:Input,value:number)=>{g.clear();g.edit(old=>({...old,[key]:value}));};
  const field=([key,label,min,max,step]:[Input,string,number,number,number])=>
    <label key={key}>{label}<input type="number" min={min} max={max} step={step} required disabled={busy}
      value={Number.isFinite(p[key])?p[key]:''} onChange={e=>update(key,e.target.valueAsNumber)}/></label>;
  const geo=['Earthquake','Wildfire','Cyclone'].includes(p.hazard);
  return <form className="ground" onSubmit={e=>{e.preventDefault();g.run();onRun();}}>
    <div className="ground-source" role="status"><Mountain size={20}/><div>
      <strong>{dem?'Mapzen terrain':state==='error'?'Terrain unavailable':'Preparing terrain'}</strong>
      <span>{dem?Math.round(dem.low)+' to '+Math.round(dem.high)+' m · '+Math.round(dem.cell)+' m grid':g.message}</span>
    </div></div>
    {state==='error'&&<button type="button" onClick={g.retry}>Retry elevation</button>}
    <div className="ground-fields">
      {fields[p.hazard].map(field)}
      {geo&&<>{field(['lat','Centre latitude',-80,80,.00001])}{field(['lon','Centre longitude',-180,180,.00001])}</>}
    </div>
    {geo&&<button type="button" disabled={busy} onClick={()=>{update('lon',+center[0].toFixed(5));update('lat',+center[1].toFixed(5));}}><LocateFixed size={14}/> Use map centre</button>}
    {field(['threshold',p.hazard==='Wildfire'?'Semi-major axis · km':'Flag '+(p.hazard==='Landslide'?'at or below':'at or above')+' · '+method.unit,...limits[p.hazard]])}
    <p>{method.description}</p>
    <div className="ground-links"><a target="_blank" rel="noreferrer" href={method.url}>{method.paper} ↗</a>
      {p.hazard==='Flood'&&<a href="https://infosys.ars.usda.gov/svn/code/third_party/climate/dat2par/tr55t.pdf" target="_blank" rel="noreferrer">TR-55 ↗</a>}</div>
    <button className="run-scenario" disabled={disabled||state!=='ready'}>{busy?'Computing exposure…':state==='loading'?'Loading terrain…':'Run simulation'} <ArrowUpRight size={16}/></button>
  </form>;
}

export function GroundResults({study:g,roads,onFocus}:{study:Study;roads:any[];onFocus:(i:number)=>void}){
  const a=g.result;
  const ranked=useMemo(()=>{
    if(!a)return [];
    const lower=['Landslide','Wildfire'].includes(a.scenario.hazard);
    const ids:number[]=[];
    for(let i=0;i<a.count;i++)if(a.classes[i]===2)ids.push(i);
    return ids.sort((i,j)=>(lower?1:-1)*(a.value[i]-a.value[j])).slice(0,6);
  },[a]);
  if(!a)return null;
  const {scenario:p}=a, m=methods[p.hazard], i=g.inspect;
  const name=(k:number)=>roads[k].properties?.road_name||roads[k].properties?.name||roads[k].properties?.id;
  const value=(k:number)=>!a.classes[k]?'Unassessed':!Number.isFinite(a.value[k])?'Flat ground':a.value[k].toFixed(m.unit==='g'?3:2)+' '+m.unit;
  return <div className="ground ground-results">
    <div className="ground-title"><Layers size={16}/> {p.hazard} exposure</div>
    <div className="ground-count"><strong>{a.flagged.toLocaleString()}</strong> of {a.count.toLocaleString()} segments flagged</div>
    <div className="ground-bar"><i style={{width:(a.flagged/a.count*100)+'%'}}/><b style={{width:(a.unknown/a.count*100)+'%'}}/></div>
    <div className="ground-key"><span>Flagged</span><span>Not flagged</span><span>{a.unknown.toLocaleString()} unknown</span></div>
    <p>{m.label} · {['Landslide','Wildfire'].includes(p.hazard)?'≤':'≥'} {p.threshold} {m.unit}.
      {p.hazard==='Flood'&&' '+a.runoff.toFixed(1)+' mm runoff before drainage.'}
      {Number.isFinite(a.min)&&' Road terrain '+Math.round(a.min)+' to '+Math.round(a.max)+' m.'}</p>
    {g.comparison&&<section className="ri-card">
      <small>PREVIOUS RUN / SAME NETWORK</small>
      <p>{g.comparison.added.toLocaleString()} newly flagged, {g.comparison.removed.toLocaleString()} no longer flagged.
        {' '}{g.comparison.unknown.toLocaleString()} excluded due to missing coverage.</p>
      <p>{g.comparison.changed.join(', ')||'Same inputs'}</p>
    </section>}
    {i!==null&&roads[i]&&<div className="ground-source"><div><strong>{name(i)}</strong>
      <span>{roads[i].properties.id}</span>
      <span>{m.label} · {value(i)}</span>
      {a.classes[i]!==0?<><span>Ground {a.low[i].toFixed(1)}–{a.high[i].toFixed(1)} m</span>
        <span>Steepest terrain {a.steep[i].toFixed(1)}°</span>
        </>
        :<span>Unknown ground or structure height</span>}</div></div>}
    <p>Screening only. Flags do not establish road damage, closure or safe passage. Mapped OSM additions are included. Image candidates are excluded. Only flagged segments enter the inspection plan.</p>
    {ranked.map(k=><button key={k} onClick={()=>onFocus(k)}><span>{name(k)}</span><b>{value(k)}</b></button>)}
    <button onClick={g.clear}>Return to road conditions</button>
  </div>;
}
