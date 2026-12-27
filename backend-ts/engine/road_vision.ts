import type {Express,Request,Response,NextFunction} from 'express';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {municipalMask} from './municipal_geometry.js';
import {MunicipalBoundaryClipper} from './boundary_clipper.js';
import {CityRegistry} from './city_registry.js';

const base=fileURLToPath(new URL('../',import.meta.url));
const dir=path.join(base,'.cache','vision');
const model=path.join(dir,'model.safetensors');
const digest='41cb7c78a1c077b4cd0f60b5ee1e8369bf16df4e6441ef22ae850580c9b87637';
const matches=(b:Buffer)=>createHash('sha256').update(b).digest('hex')===digest;
const config={
  model_type:'segformer',architectures:['SegformerForSemanticSegmentation'],
  id2label:['background','residential_area','road','river','forest','unused_land','agricultural_area'],
  depths:[2,2,2,2],hidden_sizes:[32,64,160,256],decoder_hidden_size:256,
  num_attention_heads:[1,2,5,8],patch_sizes:[7,3,3,3],strides:[4,2,2,2],sr_ratios:[8,4,2,1],layer_norm_eps:1e-6
};
function ready(){
  return fs.existsSync(model)&&fs.existsSync(path.join(dir,'config.json'))&&matches(fs.readFileSync(model));
}
function local(req:Request,res:Response,next:NextFunction){
  const origin=req.headers.origin;
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress||'')||
    !['localhost','127.0.0.1'].includes(req.hostname)||
    (origin&&!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))){
    res.status(403).json({error:'Vision scans are local only.'});return;
  }
  res.setHeader('Cache-Control','no-store');next();
}
export function mountVision(app:Express){
  let busy=false;
  app.get('/api/road-vision',local,(_req,res)=>{res.json({ready:ready()});});
  app.post('/api/road-vision/model',local,(req,res)=>{
    const data=Buffer.from(typeof req.body?.weights==='string'?req.body.weights:'','base64');
    if(!matches(data)){res.status(422).json({error:'The model did not match the published SegFormer weights.'});return;}
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(model,data);
    fs.writeFileSync(path.join(dir,'config.json'),JSON.stringify({...config,id2label:{...config.id2label}}));
    res.json({ready:true});
  });
  app.post('/api/road-vision/:city',local,(req,res)=>{
    if(busy){res.status(409).json({error:'Another image is being scanned.'});return;}
    if(!ready()){res.status(503).json({error:'Install the road model first.'});return;}
    const id=CityRegistry.normalizeCityId(String(req.params.city));
    const file=path.join(MunicipalBoundaryClipper.getPolygonCacheDir(),id+'.json');
    if(!/^[a-z0-9_-]+$/i.test(id)||!fs.existsSync(file)){res.status(422).json({error:'Municipal geometry missing.'});return;}
    const mask=municipalMask(JSON.parse(fs.readFileSync(file,'utf8')));
    const {image,bounds}=req.body??{};
    if(typeof image!=='string'||image.length>32*1024*1024||
       (bounds!=null&&(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)))){
      res.status(400).json({error:'Check the image size and coordinates.'});return;
    }
    busy=true;
    const child=spawn(process.env.RESILIO_PYTHON||'python',[path.join(base,'scripts','road_vision.py')],
      {windowsHide:true,timeout:300000,env:{...process.env,HF_HUB_OFFLINE:'1',USE_TF:'0'}});
    let output='',err='';
    child.stdout.on('data',data=>{output+=data;if(output.length>16e6)child.kill();});
    child.stderr.on('data',data=>{err=(err+data).slice(-650);});
    child.on('error',()=>{err='Could not start Python';});
    child.stdin.on('error',()=>{});
    res.on('close',()=>{if(!res.writableEnded)child.kill();});
    child.on('close',code=>{
      busy=false;
      if(res.destroyed)return;
      try{
        if(code!==0)throw Error('worker failed');
        const data=JSON.parse(output);
        if(data.error){res.status(422).json({error:data.error});return;}
        const lines=data.lines.flatMap((line:[number,number][])=>mask.clip(line).parts);
        res.json({lines,device:data.device,threshold:data.threshold,city:id,raw:data.lines.length});
      }catch{
        console.warn('Vision worker:',err);
        res.status(503).json({error:'Local vision worker failed. Check Python dependencies or try a smaller image.'});
      }
    });
    child.stdin.end(JSON.stringify({image,bounds}));
  });
}
