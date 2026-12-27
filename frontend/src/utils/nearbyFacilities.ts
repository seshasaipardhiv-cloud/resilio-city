export * from '../../../backend-ts/engine/station_search.ts';
import {fetchFacilities,nearby,type Point} from '../../../backend-ts/engine/station_search.ts';
export async function getFacilities(origin:Point,radius:number,signal:AbortSignal,refresh=false){
  // Round to a neighbourhood for the external lookup. Distances use the exact local point.
  const [lon,lat]=origin.map(v=>v.toFixed(2));
  const key=['rc-facilities-v1',lat,lon,radius].join('/');
  let cache:any;
  try{if(typeof window!=="undefined")cache=JSON.parse(localStorage.getItem(key)??'null');}catch{}
  const saved=cache&&Array.isArray(cache.elements)&&Date.now()-cache.time<7*86400000;
  const fromCache=()=>({items:nearby(cache.elements,origin,radius),time:cache.time,cached:true});
  if(saved&&!refresh&&Date.now()-cache.time<3600000)return fromCache();
  try{
    const elements=await fetchFacilities(origin,radius,signal);
    const time=Date.now();
    try{if(typeof window!=="undefined")localStorage.setItem(key,JSON.stringify({time,elements}));}catch{}
    return {items:nearby(elements,origin,radius),time,cached:false};
  }catch(err){
    if(saved&&!signal.aborted)return fromCache();
    throw err;
  }
}
