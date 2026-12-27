import type {Request,Response} from 'express';

export function routesAtPoint(payload:any){
  const names=new Set<string>();
  for(const row of payload.results??[]){
    if(!row.types?.includes('route'))continue;
    const name=row.address_components?.find((part:any)=>part.types?.includes('route'))?.long_name;
    if(typeof name==='string'&&name.trim())names.add(name);
  }
  return [...names];
}

// One explicit local lookup. Do not store Google results in the municipal atlas.
let last=0;
export async function googleRoute(req:Request,res:Response){
  res.set('Cache-Control','no-store');
  const {lat,lon}=req.query;
  if(typeof lat!=='string'||typeof lon!=='string'||!lat.trim()||!lon.trim()||
    !(Math.abs(Number(lat))<=90&&Math.abs(Number(lon))<=180)){
    res.status(400).json({error:'Invalid coordinates.'});return;
  }
  const key=process.env['GOOGLE_MAPS_API_KEY'];
  if(!key){res.status(503).json({error:'Set GOOGLE_MAPS_API_KEY in the server environment to enable live Google route names.'});return;}
  const host=req.get('origin');
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??'')||
    (host&&!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))){
    res.status(403).json({error:'Road lookup is available on localhost only.'});return;
  }
  if(Date.now()-last<1200){res.status(429).json({error:'Wait a moment and retry.'});return;}
  last=Date.now();
  try{
    const params=new URLSearchParams({latlng:Number(lat)+','+Number(lon),result_type:'route',key});
    const reply=await fetch('https://maps.googleapis.com/maps/api/geocode/json?'+params,{signal:AbortSignal.timeout(8000)});
    const payload:any=await reply.json();
    if(!reply.ok||!['OK','ZERO_RESULTS'].includes(payload.status))throw Error();
    res.json({routes:routesAtPoint(payload)});
  }catch{res.status(502).json({error:'Google Maps lookup failed. Check connectivity and Geocoding API access.'});}
}
