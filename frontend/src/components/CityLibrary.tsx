import {useEffect, useState, type CSSProperties} from 'react';
import {ArrowUpRight, Bookmark, Menu, X, RefreshCw} from 'lucide-react';
import {Brand} from './Atlas';
import {API} from '../utils/api';

export type City={id:string; name:string; state?:string; subtitle?:string; total_roads?:number; cache_status?:string;resolved_city_id?:string};
export const valid=(data:unknown):City[]=>Array.isArray(data)?data.filter(c=>typeof c?.id==='string'&&typeof c?.name==='string'&&c.id&&c.name):[];
export const format=(n?:number)=>typeof n==='number'?n.toLocaleString('en-US'):'—';
export function useNetworks(){
  const [all,set]=useState<City[]>([]);
  const [attempt,retry]=useState(0);
  const [state,status]=useState<'loading'|'ready'|'error'>('loading');
  useEffect(()=>{
    const controller=new AbortController();
    status('loading');
    const timer=setTimeout(()=>controller.abort(),25000);
    let mounted=true;
    fetch(API+'/cities',{signal:controller.signal}).then(async r=>{
      if(!r.ok) throw Error();
      const data=await r.json();
      if(!Array.isArray(data))throw Error();
      // Older running API processes may still advertise pre-clip counts.
      const manifest:Record<string,{original:number;displayed:number}>=await fetch('/networks/segment-counts.json',{signal:controller.signal,cache:'no-cache'})
        .then(r=>r.ok?r.json():{}).catch(()=>({}));
      const cityList=valid(data).map(c=>{
        const entry=manifest[c.resolved_city_id||c.id];
        return entry && c.total_roads===entry.original?{...c,total_roads:entry.displayed}:c;
      });
      if(mounted){set(cityList);status('ready')}
    }).catch(()=>{if(mounted)status('error')}).finally(()=>clearTimeout(timer));
    return ()=>{mounted=false;clearTimeout(timer);controller.abort()};
  },[attempt]);
  const ready=all.filter(c=>c.cache_status==='ready');
  const feedback=state==='error'?<div className="catalog-issue" role="alert">City directory unavailable.<button onClick={()=>retry(i=>i+1)}><RefreshCw size={16}/>Retry</button></div>:
    state==='loading'?<div role="status" className="skeleton-grid" aria-label="Loading city networks"><i/><i/><i/><i/></div>:null;
  return {all,ready,state,feedback};
}

export function useSaved(){
  const [saved,set]=useState<string[]>(()=>{
    try{const list=JSON.parse(localStorage.getItem('resilio_saved_cities')||'[]');return Array.isArray(list)?list:[]}catch{return []}
  });
  const toggle=(id:string)=>{
    const next=saved.includes(id)?saved.filter(s=>s!==id):[...saved,id];
    set(next);
    try{localStorage.setItem('resilio_saved_cities',JSON.stringify(next))}catch{/* keep in memory */}
  };
  return {saved,toggle};
}

export function CityCard({city,index,onOpen,saved,toggle}:{city:City;index:number;onOpen:()=>void;saved:boolean;toggle:(id:string)=>void}){
  const ready=city.cache_status==='ready';
  return <article className={'metro-card'+(ready?'':' unavailable')} style={{'--delay':Math.min(index,7)*45+'ms'} as CSSProperties}>
    <button className="metro-open" onClick={onOpen} aria-label={(ready?'Open ':'Request ')+city.name}>
      {ready&&<img loading={index<4?'eager':'lazy'} src={'/networks/'+encodeURIComponent(city.resolved_city_id||city.id)+'.svg'} onError={e=>{e.currentTarget.hidden=true}} alt=""/>}
      <span className="metro-content">
        <small>{city.state||'India'}</small><strong>{city.name}</strong>
        <span>{ready?format(city.total_roads)+' road segments':'Unavailable · Request map'}</span>
      </span>
      <span className="metro-open-icon"><ArrowUpRight size={21}/></span>
    </button>
    {ready&&<button className="save-city" onClick={()=>toggle(city.id)} aria-pressed={saved} aria-label={(saved?'Remove bookmark for ':'Bookmark ')+city.name}><Bookmark size={17} fill={saved?'currentColor':'none'}/></button>}
  </article>;
}

type HeaderProps={home:()=>void;cities:()=>void;guide?:()=>void;request:()=>void;account:()=>void;accountLabel:string;active:'overview'|'cities'};
export function Header({home,cities,guide,request,account,accountLabel,active}:HeaderProps){
  const [open,setOpen]=useState(false);
  const links=[['Overview',home],['Cities',cities],['How it works',guide],['Request a city',request]] as const;
  return <header className="grove-head" onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
    <button className="home-logo" onClick={home} aria-label="Resilio City home"><Brand/></button>
    <nav aria-label="Main navigation" id="main-menu" data-open={open}>
      {links.map(([label,action])=>action&&<button key={label} onClick={()=>{setOpen(false);action()}}
        aria-current={active===label.toLowerCase()?'page':undefined}>{label}</button>)}
    </nav>
    <button className="account-action" onClick={account}>{accountLabel}<ArrowUpRight size={17}/></button>
    <button className="menu-action" aria-label={open?'Close navigation':'Open navigation'} aria-controls="main-menu" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
  </header>;
}
