import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const env=process.env;
env.RESILIO_HOST='127.0.0.1';
env.PORT='3000';
env.MEMORY_PROTECTION_THRESHOLD_MB ??= '3000';
env.LOW_MEMORY_MODE ??= 'false';
env.SNAPSHOT_AUTO_BUILD ??= 'false';
env.RESILIO_DATA_DIR ??= resolve('.local/accounts');
env.JWT_SECRET ||= randomBytes(48).toString('hex');
const url=()=> 'http://127.0.0.1:'+env.PORT;
const publicUrl=()=> 'http://localhost:'+env.PORT+'/';
const open=()=> {
  if(process.argv.includes('--open') && process.platform==='win32')
    spawn('explorer.exe',[publicUrl()],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open '+publicUrl()+' in a browser.'));
};
async function healthy(){
  try {
    const result=await fetch(url()+'/api/health',{signal:AbortSignal.timeout(1800),redirect:'error'});
    const info=result.ok && await result.json();
    return info?.service==='resilio-city-api' && info.municipal_geometry===2 && info.terrain_screen===1 && info.road_coverage===2;
  } catch {return false;}
}
if(!existsSync('frontend/dist/index.html') || !existsSync('backend-ts/server.js')) {
  throw new Error('Run the frontend and backend builds before starting the server.');
}
async function portAvailable(){
  return new Promise((resolve,reject)=>{
    const socket=createServer();
    socket.once('error',err=>err.code==='EADDRINUSE'?resolve(false):reject(err));
    socket.listen(Number(env.PORT),env.RESILIO_HOST,()=>socket.close(()=>resolve(true)));
  });
}
let running=false;
for(let port=3000;port<=3010;port++){
  env.PORT=String(port);
  running=await healthy();
  if(running || await portAvailable())break;
  if(port===3010)throw new Error('No free local port between 3000 and 3010.');
  console.log('Port '+port+' is busy or running an older build.');
}
if(running){
  console.log('Resilio City is already listening at '+publicUrl());
  open();
} else {
  await import('./backend-ts/server.js');
  const ok=await healthy();
  if(ok) {
    const [home,registry]=await Promise.all([fetch(url()+'/'),fetch(url()+'/cities')]);
    const markup=await home.text();
    const script=markup.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    if(!home.ok || !script || !(await fetch(url()+script,{method:'HEAD'})).ok || !registry.ok)
      throw new Error('Incomplete frontend or API build. Check the build logs.');
    const cities=await registry.json();
    console.log('HTTP health, index, frontend bundle and directory passed. Ready networks:',cities.filter(c=>c.cache_status==='ready').length);
    console.log('Open '+publicUrl());
    open();
  } else {
    console.warn('Could not verify the HTTP connection from this session. Check '+url()+'/api/health in your browser.');
  }
}
