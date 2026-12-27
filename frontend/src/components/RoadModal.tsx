import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X,ExternalLink,ArrowUpRight} from 'lucide-react';
import {NearbyPanel,type Lookup} from './NearbyPanel';
import type {Facility} from '../utils/nearbyFacilities';
import {RoadAerial,RoadScene} from './RoadScene';
import {API} from '../utils/api';
import {bands,corridor,distance,formatExposure,meaning,nameOf,profile,roadColor,roadPalette,type Point} from '../utils/roadStudy';
import {methods,type Field,type Assessment} from '../../../backend-ts/engine/terrain_screen.ts';
import './inspector.css';

type Navigate=(id:string,lat:number,lon:number,name:string)=>void;
type Props={road:any;roads:any[];cityId:string;nearby:Lookup;locate:(f:Facility)=>void;assessment:Assessment|null;
  grid?:Field;hazard:string;onClose:()=>void;onNavigateFrom:Navigate;onNavigateTo:Navigate};
type Survey={id:string;at:string;provider:string;count:number;source:string;depth:number|null;lat:number;lon:number};
const tabs=['3D road','Condition','Satellite','Nearby services','Names & routes'];
const coord=(p:Point)=>p[1].toFixed(5)+', '+p[0].toFixed(5);
const maps=(p:Point)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(coord(p));
function NameCheck({point,onApply}:{point:Point;onApply?:(name:string)=>void}){
  const [response,set]=useState<{routes?:string[];error?:string}>();
  const [busy,wait]=useState(false);
  async function query(){
    wait(true);set(undefined);
    try{
      const r=await fetch(API+'/api/map-route-name?lat='+point[1]+'&lon='+point[0],{cache:'no-store',signal:AbortSignal.timeout(10000)});
      const value=await r.json();
      if(!value.error&&!Array.isArray(value.routes))throw Error();
      set(value);
      if(!value.error&&value.routes?.[0]&&onApply)onApply(value.routes[0]);
    }catch{set({error:'Name lookup unavailable.'});}finally{wait(false);}
  }
  return <section className="ri-card"><h3>Google Maps route name</h3>
    <p>Fetch live Google route name near {coord(point)} and show it in this inspector header for the current session (not stored permanently in the atlas).</p>
    <div className="ri-row"><button disabled={busy} onClick={query}>{busy?'Checking…':'Fetch & use Google name'}</button>
      <a target="_blank" rel="noreferrer" href={maps(point)}>Open Google Maps <ExternalLink size={13}/></a></div>
    {response&&<div role="status">
      {response.error?<p>{response.error}</p>:
        response.routes?.length?<p>Matched: {response.routes.map(rName=>(
          <button key={rName} type="button" style={{marginRight:6}} onClick={()=>onApply?.(rName)}>{rName}</button>
        ))}</p>:<p>No matching route returned.</p>}
    </div>}
  </section>;
}
export default function RoadModal(props:Props){
  return createPortal(<Inspector {...props}/>,document.body);
}
export function Inspector({initialTab=0,road,roads,cityId,nearby,locate,onClose,grid,assessment:a,hazard,onNavigateFrom,onNavigateTo}:Props & {initialTab?:number}){
  const ref=useRef<HTMLDialogElement>(null);
  const [tab,show]=useState(initialTab);
  const [googleName,setGoogleName]=useState<string|null>(null);
  const [{records,configured,error},save]=useState<{records:Survey[];configured?:boolean;error?:boolean}>({records:[]});
  useEffect(()=>{
    const dialog=ref.current!;dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useEffect(()=>{
    const abort=new AbortController();
    async function refresh(){
      try{
        const res=await fetch(API+'/api/cities/'+encodeURIComponent(cityId)+'/verified-road-surveys',{cache:'no-store',signal:abort.signal});
        if(!res.ok)throw Error();
        const value=await res.json();
        if(!Array.isArray(value.records))throw Error();
        if(!abort.signal.aborted)save(value);
      }catch{if(!abort.signal.aborted)save({records:[],error:true});}
    }
    refresh();const interval=setInterval(refresh,60000);
    return ()=>{abort.abort();clearInterval(interval);};
  },[cityId]);
  const {parts,index:i,forks}=useMemo(()=>corridor(roads,road),[roads,road]);
  const samples=useMemo(()=>profile(parts,grid,a),[parts,grid,a]);
  const origin=nearby.point;
  const closest=useMemo(()=>origin?samples.reduce((k,s,j)=>distance(origin,s.point)<distance(origin,samples[k].point)?j:k,0):Math.floor(samples.length/2),[samples,origin?.[0],origin?.[1]]);
  const [position,jump]=useState<number|null>(null);
  const cursor=Math.min(position??closest,samples.length-1),focus=samples[cursor];
  const p=roads[i]?.properties??road.properties??{},b=p.baseline??p,osmName=nameOf(p)||'Unnamed street',name=googleName||osmName;
  const survey=records.find(r=>String(r.id)===String(p.id));
  const surveyState=error?'Survey service unavailable':configured===undefined?'Checking survey feed…':!configured?'No live survey feed connected':!survey?'No matching verified survey':'Latest matched survey';
  const result=a&&a.classes[i],legacy=p.simulation;
  const band=bands[roadPalette.indexOf(roadColor(b))];
  const start=samples[0]?.point,end=samples[samples.length-1]?.point,point=origin??focus?.point;
  const navigate=(action:Navigate)=>{if(point){action(p.id,point[1],point[0],name);onClose();}};
  const observation=<section className="ri-card"><small>FIELD EVIDENCE</small><h3>{surveyState}</h3>
    {survey&&<><p>{new Date(survey.at).toLocaleString()} · {survey.count} reported potholes · {survey.depth==null?'Depth unmeasured':survey.depth+' mm measured depth'}</p>
      <a href={survey.source} rel="noreferrer" target="_blank">{survey.provider} <ExternalLink size={12}/></a>
      {samples.length>0&&<button onClick={()=>{const xy:Point=[survey.lon,survey.lat];jump(samples.reduce((k,s,j)=>distance(xy,s.point)<distance(xy,samples[k].point)?j:k,0));show(0);}}>Locate nearest sample</button>}</>}
    <p>Survey dates describe past observations. The road condition index (RCI) below is a snapshot estimate.</p>
    <div className="ri-between"><strong>{band}</strong><span>{Number.isFinite(b.rci)?'RCI '+b.rci.toFixed(1)+'/100':b.smoothness?'Mapped smoothness · '+b.smoothness:'No RCI'}</span></div>
    <p>{[b.highway_class||b.highway,b.surface,b.is_bridge&&'Bridge',b.is_tunnel&&'Tunnel'].filter(Boolean).join(' · ')||'No construction details'}</p>
  </section>;
  const impact=<section className="ri-card"><small>SELECTED SEGMENT</small>
    {a?<><h3>{hazard} · {result===2?'Flagged':result===1?'Below concern level':'Unassessed'}</h3>
      {!!result?<><strong>{methods[hazard].label} · {formatExposure(a.value[i],a)}</strong>
        <p>Threshold {formatExposure(a.scenario.threshold,a)} · Ground {a.low[i].toFixed(1)}–{a.high[i].toFixed(1)} m · Max terrain slope {a.steep[i].toFixed(1)}°</p>
        {result===2&&<p>{meaning[hazard][0]} {meaning[hazard][1]}</p>}</>:<p>Insufficient terrain or unsupported structure.</p>}
      <p>Exposure screening cannot determine new pavement damage, closure or safe passage.</p></>:
      legacy?<><h3>{hazard} · Experimental model</h3><strong>{legacy.damage_type||legacy.damage_state||'Damage unspecified'}</strong>
        <p>{legacy.is_closed?'Simulated closure · ':''}{Number.isFinite(legacy.rci)?'Scenario RCI '+legacy.rci:'No scenario RCI'}</p>
        {Number.isFinite(legacy.max_surface_temperature)&&<p>Model surface peak {legacy.max_surface_temperature} &deg;C</p>}
        {Number.isFinite(legacy.wildfire_exposure?.fire_overlap_length_m)&&<p>Model fire overlap {legacy.wildfire_exposure.fire_overlap_length_m.toFixed(1)} m</p>}
        {Number.isFinite(legacy.rci)&&Number.isFinite(b.rci)&&<p>RCI change {(legacy.rci-b.rci).toFixed(1)} points</p>}
        <p>{meaning[hazard]?.[0]}</p></>:<><h3>No scenario for this segment</h3><p>Run a simulation to compare its exposure with the baseline.</p></>}
  </section>;
  return <dialog className="road-inspector" ref={ref} aria-labelledby="ri-title"
    onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===ref.current)onClose();}}>
    <div className="ri-shell">
      <header><div><small>ROAD INSPECTOR &nbsp; / &nbsp; {cityId.toUpperCase()}{googleName?' · GOOGLE MAPS NAME':''}</small>
        <h2 id="ri-title">{name}</h2><small>{p.id} · {parts.length} connected segments{googleName&&googleName!==osmName?` · OSM: ${osmName}`:''}</small></div>
        <button className="ri-close" aria-label="Close road inspector" onClick={onClose}><X size={19}/></button></header>
      <nav aria-label="Road details">{tabs.map((t,k)=><button key={t} aria-pressed={tab===k} onClick={()=>show(k)}>{t}</button>)}</nav>
      <div className="ri-body" key={tab}>
        {tab===0&&<div className="ri-grid">
          <div>{focus?<><RoadScene grid={grid} survey={survey} samples={samples} roads={roads} assessment={a} cursor={cursor} select={jump}/>
            <p>Sample · {coord(focus.point)} · {roads[focus.i]?.properties?.id??p.id}</p>
            <p>{grid?'Mapzen ground · '+Math.round(grid.cell)+' m cells. Ground height may differ from bridge decks or pavement.':'No terrain samples available.'} {forks?'Stopped at a branch. ':''}Extent follows connected mapped segments within the city.</p></>:<p>Road geometry unavailable.</p>}</div>
          <aside>{impact}{observation}</aside>
        </div>}
        {tab===1&&<><div className="ri-grid">{observation}{impact}</div>
          {a&&<section className="ri-card"><h3>Scenario assumptions</h3><p>{methods[hazard].description}</p>
            <a href={methods[hazard].url} target="_blank" rel="noreferrer">{methods[hazard].paper} <ExternalLink size={12}/></a></section>}
          <p>OpenStreetMap geometry and model scores cannot establish actual pavement distress. Missing observations do not indicate an intact surface.</p></>}
        {tab===2&&(focus?<><RoadAerial samples={samples} roads={roads} assessment={a} survey={survey??null} hazard={hazard}/><div className="ri-grid" style={{marginTop:12}}>{observation}{impact}</div></>:<p>No mapped road geometry.</p>)}
        {tab===3&&<NearbyPanel lookup={nearby} onLocate={locate}/>}
        {tab===4&&<div className="ri-grid"><div className="ri-card"><small>MAPPED EXTENT</small><h3>{name}</h3>
          {start&&end&&<><p>A · {coord(start)}</p><p>B · {coord(end)}</p><p>© OpenStreetMap contributors. Stops at ambiguous intersections, disconnected geometry and municipal limits.</p></>}
          {p.osm_way?<p>Routing on scanned additions is unavailable in the saved graph.</p>:point&&<div className="ri-row">
            <button onClick={()=>navigate(onNavigateFrom)}>Route from here <ArrowUpRight size={14}/></button>
            <button onClick={()=>navigate(onNavigateTo)}>Route to here <ArrowUpRight size={14}/></button></div>}
          <p>Routes use the saved network. Terrain flags do not update routing.</p>
        </div>{point&&<NameCheck point={point} onApply={setGoogleName}/>}</div>}
      </div>
    </div>
  </dialog>;
}
