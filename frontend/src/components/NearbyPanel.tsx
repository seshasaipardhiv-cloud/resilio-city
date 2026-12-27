import {useEffect,useState} from 'react';
import {Hospital,Flame,Shield,MapPin,ExternalLink,RefreshCw,Navigation2} from 'lucide-react';
import {getFacilities,kinds,nearby,labels,type Kind,type Facility,type Point} from '../utils/nearbyFacilities';
import './nearby.css';

const icons={hospital:Hospital,fire_station:Flame,police:Shield};
const format=(d:number)=>d<1?Math.round(d*1000)+' m':d.toFixed(2)+' km';
export function useFacilities(city:string,point:Point|null,local?:{places:any[];time:number}|null){
  const [radius,setRadius]=useState(5),[nonce,set]=useState(0);
  const lon=point?.[0],lat=point?.[1];
  const key=[city,lon,lat,radius,nonce].join('/');
  const [result,save]=useState<{key:string;items:Facility[];time?:number;cached?:boolean;partial?:boolean;error?:boolean}>();
  useEffect(()=>{
    if(lon==null||lat==null)return;
    const abort=new AbortController();
    const timer=setTimeout(()=>{
      getFacilities([lon,lat],radius,abort.signal,nonce>0).then(data=>{
        if(!abort.signal.aborted)save({key,...data});
      }).catch(()=>{
        if(abort.signal.aborted)return;
        if(local?.places.length)save({key,items:nearby(local.places,[lon,lat],radius),time:local.time,cached:true,partial:true});
        else save({key,items:[],error:true});
      });
    },225);
    return ()=>{clearTimeout(timer);abort.abort();};
  },[key,lon,lat,radius,nonce,local]);
  return {point,radius,setRadius,retry:()=>set(x=>x+1),data:result?.key===key?result:undefined};
}
export type Lookup=ReturnType<typeof useFacilities>;
export function NearbyPanel({lookup,onLocate,compact=false}:{lookup:Lookup;onLocate:(f:Facility)=>void;compact?:boolean}){
  const {point,radius,setRadius,retry,data}=lookup;
  const [filter,choose]=useState<Kind|'all'>('all');
  const [limit,more]=useState(12);
  if(!point)return <section className="nearby">This selection has no usable location. Select a road on the map.</section>;
  const items=data?.items??[];
  const list=filter==='all'?items:items.filter(f=>f.type===filter);
  const first=kinds.map(k=>list.find(f=>f.type===k)).filter((v):v is Facility=>!!v).sort((a,b)=>a.km-b.km);
  const rows=filter==='all'?[...first,...list.filter(f=>!first.includes(f))]:list;
  return <section className={'nearby'+(compact?' nearby-small':'')} aria-label="Nearby emergency services">
    <header><div><h3>Nearby emergency services</h3>
      <small>Road point · {point[1].toFixed(5)}, {point[0].toFixed(5)}</small></div>
      <div className="near-range">{[2,5,10,20].map(r=><button key={r} aria-pressed={r===radius}
        onClick={()=>{setRadius(r);more(12);}}>{r} km</button>)}
      <button title="Refresh OpenStreetMap" aria-label="Refresh facilities" onClick={retry}><RefreshCw size={13}/></button></div>
    </header>
    <div className="near-filters">{kinds.map(k=>{
      const Icon=icons[k];return <button key={k} data-kind={k} aria-pressed={filter===k} onClick={()=>{choose(filter===k?'all':k);more(12);}}>
        <Icon size={18}/>{labels[k]} <b>{!data||data.error?'–':items.filter(f=>f.type===k).length}</b></button>;
    })}</div>
    <div role="status">{!data?'Looking up mapped facilities…':data.error?'Station lookup unavailable. Retry or use the map searches below.':
      !rows.length?'No matching facilities found in this radius. Try a wider search.':
      (filter==='all'?'Closest of each type first. ':'')+'Straight-line distance from the road. Availability and access are unverified.'}</div>
    {data?.partial&&<small>Live lookup unavailable. Showing saved city data only. Stations beyond the scanned area may be missing.</small>}
    {data?.error&&<div className="near-range">{kinds.map(k=><a key={k} target="_blank" rel="noreferrer"
      href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(labels[k]+' near '+point[1]+','+point[0])}>{labels[k]} ↗</a>)}</div>}
    <div className="near-list">{rows.slice(0,limit).map(f=>{
      const Icon=icons[f.type];return <article key={f.id} data-kind={f.type}>
        <Icon size={18}/><div><strong>{f.name}</strong>
        <small>{f.address||[f.lat.toFixed(5),f.lon.toFixed(5)].join(', ')} · <a href={'https://www.openstreetmap.org/'+f.id} target="_blank" rel="noreferrer">OSM <ExternalLink size={10}/></a></small></div>
        <b>{format(f.km)}</b><div className="near-range">
          <button onClick={()=>onLocate(f)}><MapPin size={13}/> Show on map</button>
          <a href={'https://www.google.com/maps/dir/?api=1&origin='+point[1]+','+point[0]+'&destination='+f.lat+','+f.lon+'&travelmode=driving'} target="_blank" rel="noreferrer"><Navigation2 size={13}/> Directions</a>
        </div></article>;
    })}</div>
    {rows.length>limit&&<button onClick={()=>more(limit+24)}>More facilities ({rows.length-limit})</button>}
    <small><a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
      {data?.time?' · '+(data.cached?'Cached ':'Retrieved ')+new Date(data.time).toLocaleString():''}. Coverage may be incomplete. Directions ignore simulated closures.</small>
  </section>;
}
