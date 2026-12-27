import {overpass,type Point} from './nearbyFacilities.ts';
import {missingStreets,type Street,type Mask} from './nearbyStreets.ts';

export type Bounds=[number,number,number,number];
export function extent(paths:{path:Point[]}[]):Bounds{
  let w=180,s=90,e=-180,n=-90;
  for(const ring of paths)for(const [x,y] of ring.path){
    w=Math.min(w,x);s=Math.min(s,y);e=Math.max(e,x);n=Math.max(n,y);
  }
  return [w,s,e,n];
}
export function tiles([w,s,e,n]:Bounds){
  const list:Bounds[]=[];
  const cols=Math.ceil((e-w)/.21),rows=Math.ceil((n-s)/.21);
  if(!(cols>0&&rows>0)||cols*rows>100)throw Error('Check the city boundary before scanning.');
  const dx=(e-w)/cols,dy=(n-s)/rows;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)
    list.push([w+i*dx-.006,s+j*dy-.006,w+(i+1)*dx+.006,s+(j+1)*dy+.006]);
  return list;
}
export async function scanCity(bounds:Bounds,mask:Mask,edges:any[],previous:Street[],signal:AbortSignal,
                                progress:(done:number,total:number)=>void,stations?:(places:any[])=>void){
  const boxes=tiles(bounds);
  const seen=new Set<number>();
  const places=new Map<string,any>();
  const result=[...previous];
  for(let i=0;i<boxes.length;i++){
    progress(i,boxes.length);
    const [w,s,e,n]=boxes[i];
    const bbox=[s,w,n,e].map(v=>v.toFixed(6)).join(',');
    const filter='^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(residential|service|living_street|unclassified|road|track)$';
    const services='(nwr["amenity"~"^(hospital|fire_station|police)$"]('+bbox+');nwr["healthcare"="hospital"]('+bbox+'););out center;';
    const query='[out:json][timeout:60];'+services+'way["highway"~"'+filter+'"]["area"!="yes"]('+bbox+');out geom;';
    const data=await overpass(query,signal,70000);
    signal.throwIfAborted();
    const fresh=data.filter(f=>{
      if(!f.tags?.highway){
        if(f.tags?.amenity||f.tags?.healthcare)places.set(f.type+'/'+f.id,f);
        return false;
      }
      if(seen.has(f.id))return false;
      if(!Number.isSafeInteger(f.id)||!Array.isArray(f.geometry)||f.geometry.length<2||
        f.geometry.some((p:any)=>!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon)))throw Error('Incomplete street geometry');
      seen.add(f.id);return true;
    });
    for(const road of missingStreets(fresh,mask,edges,result))result.push(road);
    progress(i+1,boxes.length);
  }
  if(!seen.size)throw Error('No mapped streets returned');
  stations?.([...places.values()]);
  return result;
}
// Store vector additions only. No submitted image or selected emergency location.
export async function streetCache(key:string,roads?:Street[],places?:any[]):Promise<{roads:Street[];places:any[];time:number}|null>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('resilio-streets-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('cities');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('cities',roads?'readwrite':'readonly');
      const store=tx.objectStore('cities');
      const op=roads?store.put({time:Date.now(),roads,places},key):store.get(key);
      tx.oncomplete=()=>{
        db.close();
        const data=op.result;
        resolve(!roads&&data&&Date.now()-data.time<7*86400000?data:null);
      };
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  });
}

const base64=(blob:Blob)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error('Could not read image'));
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);
  reader.readAsDataURL(blob);
});
export async function scanImage(api:string,city:string,file:File,bounds:Bounds|null,mask:Mask,signal:AbortSignal,note:(message:string)=>void,localWeights?:File){
  if(file.size>24*1024*1024)throw Error('Use a crop smaller than 24 MB.');
  const target=api+'/api/road-vision';
  const call=async(path:string,data?:any)=>{
    const res=await fetch(target+path,{signal,...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
    const doc=await res.json();
    if(!res.ok)throw Error(doc.error||'Vision service unavailable.');
    return doc;
  };
  note('Checking local model…');
  if(!(await call('')).ready){
    if(localWeights){
      if(localWeights.size>18000000)throw Error('Choose the original SegFormer checkpoint.');
      note('Verifying local checkpoint...');
      await call('/model',{weights:await base64(localWeights)});
    }else{
    note('Downloading SegFormer weights · 14.9 MB');
    const weights=await fetch('https://huggingface.co/Pranilllllll/segformer-satellite-segementation/resolve/main/model.safetensors',{signal,referrerPolicy:'no-referrer'}).catch(()=>{throw Error('Cannot reach Hugging Face for the road model. Reconnect and retry.');});
    if(!weights.ok)throw Error('Model download failed. Reconnect and retry.');
    await call('/model',{weights:await base64(await weights.blob())});
    }
  }
  note('Scanning overlapping 512 px patches on this computer…');
  const data=await call('/'+encodeURIComponent(city),{image:await base64(file),bounds});
  const paths:Point[][]=data.lines.flatMap((line:Point[])=>mask.clip(line).parts);
  return {paths,device:data.device,raw:data.raw};
}
