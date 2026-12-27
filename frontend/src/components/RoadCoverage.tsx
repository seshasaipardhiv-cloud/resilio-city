import {useEffect,useMemo,useRef,useState} from 'react';
import {ScanLine,Map,ImagePlus,X} from 'lucide-react';
import {API} from '../utils/api';
import {extent,scanCity,scanImage,streetCache,type Bounds} from '../utils/roadCoverage';
import type {Point} from '../utils/nearbyFacilities';
import type {Street,Mask} from '../utils/nearbyStreets';
import './coverage.css';

type Props={city:string;cacheKey:string;paths:{path:Point[]}[];mask:Mask;roads:any[];extra:Street[];
  onStreets:(roads:Street[],places:any[])=>void;onVision:(paths:Point[][])=>void;close:()=>void;quick:()=>void};
export default function RoadCoverage({city,cacheKey,paths,mask,roads,extra,onStreets,onVision,close,quick}:Props){
  const [files,select]=useState<File[]>([]);
  const [weights,setWeights]=useState<File>();
  const [manual,setManual]=useState(false);
  const [message,note]=useState('');
  const [active,start]=useState(false);
  const [progress,update]=useState(0);
  const [limits,edit]=useState(['','','','']);
  const ref=useRef<AbortController|null>(null);
  useEffect(()=>()=>ref.current?.abort(),[]);
  const bounds=useMemo(()=>extent(paths),[paths]);
  const run=async(vision=false)=>{
    if(ref.current)return;
    const controller=new AbortController(),signal=controller.signal;
    ref.current=controller;start(true);update(0);
    try{
      if(vision&&files.length){
        const box=manual?limits.map(Number) as Bounds:null;
        if(box&&(limits.some(x=>!x.trim())||!box.every(Number.isFinite)||box[0]>=box[2]||box[1]>=box[3]||
          box[0]>=bounds[2]||box[2]<=bounds[0]||box[1]>=bounds[3]||box[3]<=bounds[1]))throw Error('Enter the exact bounds of an image overlapping the city.');
        const candidates:Point[][]=[];
        for(const [i,file] of files.entries()){
          const result=await scanImage(API,city,file,box,mask,signal,text=>note((i+1)+' / '+files.length+' ? '+text),weights);
          signal.throwIfAborted();
          for(const line of result.paths)candidates.push(line);
          update((i+1)/files.length);
        }
        onVision(candidates);
        note(candidates.length.toLocaleString()+' candidate lines inside the boundary. Purple lines require review.');
      }else{
        let places:any[]=[];
        const found=await scanCity(bounds,mask,roads,extra,signal,(i,total)=>{
          update(i/total);note('Scanning city · '+i+' / '+total+' areas checked');
        },items=>{places=items;});
        signal.throwIfAborted();
        onStreets(found,places);
        const saved=await streetCache(cacheKey,found,places).then(()=>true,()=>false);
        note((found.length-extra.length).toLocaleString()+' additional mapped segments and '+places.length+' station records. '+(saved?'Saved on this device for 7 days.':'This session only.'));
      }
    }catch(err){
      if(!signal.aborted)note((err instanceof Error?err.message:'Scan unavailable')+' No partial results applied.');
    }finally{
      ref.current=null;start(false);
    }
  };
  return <div className="coverage-wrap" onClick={e=>{if(e.target===e.currentTarget&&!active)close();}}>
    <section role="dialog" aria-label="Road coverage" aria-modal="true" className="coverage">
      <header><ScanLine size={24}/><h2>Road coverage</h2><button aria-label="Close road coverage" onClick={close}><X size={18}/></button></header>
      <p>{roads.length.toLocaleString()} saved segments · {extra.length.toLocaleString()} additional mapped segments</p>
      <div><h3><Map size={18}/> Check the full municipality</h3>
        <p>Look for public streets missing from this snapshot. The scan queries OpenStreetMap one area at a time and clips roads at the boundary. Large cities may take several minutes.</p>
        <p>Mapped additions share condition colors and enter terrain screening. Routing uses the saved network.</p>
        <button disabled={active} onClick={()=>run()}>Scan entire city</button>
        <button disabled={active} onClick={()=>{quick();close();}}>Check map centre</button>
      </div>
      <div><h3><ImagePlus size={18}/> Detect roads with SegFormer</h3>
        <p>Use a licensed, north-up satellite image without map overlays. Select one or more GeoTIFFs (4326 or 3857) covering the city, or enter the image bounds for a PNG, JPEG or WebP. Each side must be 128–4096 px.</p>
        <input aria-label="Local satellite image" type="file" multiple accept=".tif,.tiff,.png,.jpg,.jpeg,.webp" disabled={active}
          onChange={e=>{const input=Array.from(e.target.files??[]);select(input);setManual(input.length===1&&!/\.tiff?$/i.test(input[0].name));}}/>
        <label><input type="checkbox" disabled={active||files.length>1} checked={manual} onChange={e=>setManual(e.target.checked)}/> Enter image bounds in decimal degrees</label>
        {manual&&<div className="coverage-bounds">{['West','South','East','North'].map((title,i)=>
          <label key={title}>{title}<input type="number" step="any" value={limits[i]} disabled={active}
            onChange={e=>edit(limits.map((x,j)=>i===j?e.target.value:x))}/></label>)}</div>}
        <p>Images stay local. The first scan downloads a 14.9 MB <a href="https://huggingface.co/Pranilllllll/segformer-satellite-segementation" target="_blank" rel="noreferrer">Kathmandu-trained model</a>. Purple candidates may include false positives and are excluded from simulations.</p>
        <details><summary>Use a previously downloaded model</summary>
          <label>Original model.safetensors from the linked repository
            <input type="file" accept=".safetensors" disabled={active} onChange={e=>setWeights(e.target.files?.[0])}/>
          </label></details>
        <button disabled={!files.length||active} onClick={()=>run(true)}>Scan satellite image</button>
        <button disabled={active} onClick={()=>onVision([])}>Clear candidates</button>
      </div>
      {active&&<progress value={progress||undefined} max={1}/>}
      <output>{message}</output>
      {active?<button onClick={()=>{ref.current?.abort();note('Scan cancelled');}}>Stop scan</button>:<button onClick={close}>View map</button>}
    </section>
  </div>;
}
