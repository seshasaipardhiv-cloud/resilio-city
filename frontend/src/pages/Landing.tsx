import {useEffect,useRef,useState} from 'react';
import axios from 'axios';
import {ArrowUpRight,Bookmark, Search, X, SlidersHorizontal} from 'lucide-react';
import {API} from '../utils/api';
import {Header,CityCard,useNetworks,useSaved,valid,type City} from '../components/CityLibrary';

type Props={onSelectCity:(id:string,name:string)=>void;onLogout:()=>void;onPetition:()=>void;onHome:()=>void;onSignIn:()=>void;signedIn:boolean};
export default function Landing({onSelectCity,onLogout,onPetition,onHome,onSignIn,signedIn}:Props){
  const {all:registry,state,feedback}=useNetworks();
  const {saved,toggle}=useSaved();
  const [query,setQuery]=useState('');
  const [region,setRegion]=useState('');
  const [sort,setSort]=useState('name');
  const [onlySaved,limit]=useState(false);
  const [results,setResults]=useState<City[]>([]);
  const [searchState,setSearchState]=useState('');
  const q=query.trim().toLowerCase();
  const input=useRef<HTMLInputElement>(null);
  const container=useRef<HTMLElement>(null);
  useEffect(()=>{
    const focus=(e:KeyboardEvent)=>{
      if(e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&document.activeElement!==input.current){
        e.preventDefault();input.current?.focus();
      }
    };
    window.addEventListener('keydown',focus);
    return ()=>window.removeEventListener('keydown',focus);
  },[]);
  useEffect(()=>{
    setResults([]);
    if(q.length<2){setSearchState('');return}
    setSearchState('Searching…');
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const {data}=await axios.get(API+'/cities/search',{params:{q},signal:controller.signal,timeout:15000});
        if(controller.signal.aborted)return;
        setResults(valid(data?.results));setSearchState('');
      }catch{if(!controller.signal.aborted)setSearchState('Extended search unavailable. Showing local matches.')}
    },300);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[q]);
  const cities=new Map<string,City>();
  for(const city of registry){
    if([city.name,city.state,city.id,city.subtitle].join(' ').toLowerCase().includes(q))cities.set(city.id,city);
  }
  for(const city of results)if(!cities.has(city.id))cities.set(city.id,registry.find(c=>c.id===city.id)??city);
  const entries=Array.from(cities.values()).sort((a,b)=>Number(b.cache_status==='ready')-Number(a.cache_status==='ready')||a.name.localeCompare(b.name));

  const options=[...new Set(registry.flatMap(city=>city.state?[city.state]:[]))].sort();
  const filtered=entries.filter(city=>(!region||city.state===region)&&(!onlySaved||saved.includes(city.id)));
  if(sort==='size')filtered.sort((a,b)=>(b.total_roads??-1)-(a.total_roads??-1));
  const reset=()=>{setRegion('');limit(false);setQuery('');setSort('name');input.current?.focus()};
  const single=filtered.filter(c=>c.cache_status==='ready');
  return <main className="grove explorer" ref={container}>
    <div className="explorer-roof">
      <Header active="cities" home={onHome} cities={()=>container.current?.scrollTo({top:0})} request={onPetition} account={signedIn?onLogout:onSignIn} accountLabel={signedIn?'Sign out':'Sign in'}/>
      <div className="explorer-head">
        <div className="kicker"><span className="signal-dot"/>India / Road networks</div>
        <h1>Explore <em>cities.</em></h1>
        <div className="catalog-actions">
          <label className="search-field"><Search size={21}/><input aria-label="Search cities or states" type="search" placeholder="Search by city or state" value={query} ref={input}
            onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&single.length===1)onSelectCity(single[0].id,single[0].name)}}/>
            {!query&&<kbd>/</kbd>}
          </label>
          <label className="select-field"><SlidersHorizontal size={17}/>
            <select aria-label="Filter by state" value={region} onChange={e=>setRegion(e.target.value)}>
              <option value="">All states & UTs</option>{options.map(s=><option key={s}>{s}</option>)}
            </select>
          </label>
          <button className="saved-filter" aria-pressed={onlySaved} onClick={()=>limit(s=>!s)}><Bookmark size={18} fill={onlySaved?'currentColor':'none'}/>Saved ({saved.length})</button>
        </div>
      </div>
    </div>
    <section className="block catalog-body">
      <div className="catalog-meta">
        <span role="status">{state==='ready'?single.length+' available'+(region?' in '+region:'')+(onlySaved?' · Saved':''):''}</span>
        {(region||onlySaved||query)&&<button onClick={reset}><X size={16}/>Clear filters</button>}
        <select aria-label="Sort city cards" value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="name">Name, A–Z</option><option value="size">Most road segments</option>
        </select>
      </div>
      {searchState&&<p role="status">{searchState}</p>}
      {feedback||(!filtered.length?<div className="no-matches"><h2>{onlySaved&&!saved.length?'No cities saved yet':'No matches'}</h2>
        <p>{onlySaved&&!saved.length?'Use the bookmark on any city to save it on this device.':'Try a different name or clear your filters.'}</p>
        <button className="inline-link" onClick={reset}>Show all cities <ArrowUpRight size={19}/></button>
      </div>:<div className="city-grid">{filtered.map((city,i)=><CityCard city={city} key={city.id} index={i} saved={saved.includes(city.id)} toggle={toggle}
        onOpen={()=>city.cache_status==='ready'?onSelectCity(city.id,city.name):onPetition}/>)}</div>)}
      <div className="ask-network">Can’t find your city? <button className="inline-link" onClick={onPetition}>Request a city <ArrowUpRight size={18}/></button></div>
    </section>
  </main>
}
