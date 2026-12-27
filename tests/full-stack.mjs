import http from 'node:http';
import {Duplex} from 'node:stream';
import {gunzipSync} from 'node:zlib';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'resilio-test-'));
process.env.RESILIO_DATA_DIR=dir;
process.env.LOW_MEMORY_MODE='false';
process.env.MEMORY_PROTECTION_THRESHOLD_MB='3000';
process.env.SNAPSHOT_AUTO_BUILD='false';
delete process.env.EMAIL_USER;delete process.env.EMAIL_PASS;
let server;
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function(){server=this;return this};
await import('../backend-ts/server.js');
http.Server.prototype.listen=listen;
const request=(path,body,token)=>new Promise((resolve,reject)=>{
  const chunks=[];
  const stream=new Duplex({
    read(){},
    write(data,encoding,done){chunks.push(Buffer.from(data));done()}
  });
  stream.remoteAddress='127.0.0.1';
  stream.setTimeout=stream.setNoDelay=stream.setKeepAlive=()=>stream;
  stream.destroySoon=()=>stream.end();
  stream.on('error',reject);
  stream.on('finish',()=>{
    try{
      const raw=Buffer.concat(chunks);
      const index=raw.indexOf('\r\n\r\n');
      const header=raw.subarray(0,index).toString();
      const code=Number(header.split(' ')[1]);
      let content=raw.subarray(index+4);
      if(/transfer-encoding: chunked/i.test(header)){
        const data=[];
        while(content.length){
          const i=content.indexOf('\r\n'),n=parseInt(content.subarray(0,i).toString(),16);
          if(!n)break;
          data.push(content.subarray(i+2,i+2+n));content=content.subarray(i+4+n);
        }
        content=Buffer.concat(data);
      }
      if(/content-encoding: gzip/i.test(header))content=gunzipSync(content);
      const value=/application\/(geo\+)?json/i.test(header)?JSON.parse(content.toString()):content.toString();
      console.log('CHECK',path, code,content.length, value?.detail||value?.error||'',Array.isArray(value)?value.length:'');
      resolve({code,value});
    }catch(e){reject(e)}
  });
  const text=body?JSON.stringify(body):'';
  const auth=token?'Authorization: Bearer '+token+'\r\n':'';
  server.emit('connection',stream);
  stream.push(Buffer.from((body?'POST ':'GET ')+path+' HTTP/1.1\r\nHost: localhost:3000\r\nConnection: close\r\nAccept-Encoding: gzip\r\n'+auth+'Content-Type: application/json\r\nContent-Length: '+Buffer.byteLength(text)+'\r\n\r\n'+text));
});
const run=async()=>{
  const call=async(path,body,token,expected=200)=>{
    const {code,value}=await request(path,body,token);assert.equal(code,expected,path);return value;
  };
  const html=await call('/');
  const script=html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script);await call(script);
  await call('/api/health');
  const vision=await call('/api/road-vision');
  assert.equal(typeof vision.ready,'boolean');
  await call('/api/road-vision/model',{weights:'YWJj'},null,422);
  const endpoint='/api/cities/coimbatore/emergency-facilities/nearby';
  await call(endpoint,null,null,400);
  const oldFetch=globalThis.fetch;
  try{
    globalThis.fetch=async url=>{
      assert.equal(new URL(url).hostname,'overpass-api.de');
      return Response.json({elements:[
        {type:'way',id:15,center:{lat:11.005,lon:77},tags:{amenity:'police'}},
        {type:'node',id:25,lat:11,lon:77.01,tags:{amenity:'hospital'}},
        {type:'node',id:35,lat:12,lon:78,tags:{amenity:'fire_station'}}]});
    };
    const q=endpoint+'?lat=11&lon=77&radius_km=5';
    const result=await call(q);
    assert.deepEqual(result.candidates.map(f=>f.id),['way/15','node/25']);
    assert.equal((await call(q+'&emergency_type=FIRE')).facility_count,0);
    globalThis.fetch=async()=>Response.json({remark:'timeout',elements:[]});
    await call(q,null,null,503);
  }finally{globalThis.fetch=oldFetch;}
  const cities=await call('/cities');
  const ready=cities.filter(c=>c.cache_status==='ready');
  console.log('CHECK ready',ready.length,'unavailable',cities.filter(c=>c.cache_status!=='ready').map(c=>c.id).join(','));
  assert.equal(ready.find(c=>c.id==='coimbatore')?.total_roads,57218);
  assert.equal(ready.filter(c=>/^(synthetic_|hypothetical_)/.test(c.id)).length,0);
  assert.ok(ready.every(c=>c.total_roads>0));
  const states=await call('/api/india/states');
  assert.ok(states.states.length);
  const places=await call('/api/india/locations/search?q=Chennai');
  assert.ok(places.results.some(p=>p.place_name==='Chennai'));
  await call('/networks/coimbatore.svg');
  if(process.env.TEST_ALL_CITIES==='1'){
    for(const c of ready){
      const city=await call('/cities/'+c.id+'/load');
      assert.ok(city.roads===c.total_roads && city.center_lat && city.center_lon && city.bbox?.length===4,c.id);
      assert.equal(city.resolved_city_id,c.resolved_city_id);
      const asset=name=>JSON.parse(readFileSync(new URL('../backend-ts/'+name,import.meta.url)));
      assert.deepEqual(city.boundary_metadata.boundary_geometry,
        asset('municipal_polygons_cache/'+c.resolved_city_id+'.json'),c.id);
      assert.equal(city.roads,asset('.cache/municipal/'+c.resolved_city_id+'.geojson.gz.json').displayed,c.id);
    }
  }
  await call('/auth/me',null,null,401);
  const creds={name:'Local Test',email:'test@example.invalid',password:randomUUID()};
  await call('/auth/register',creds);
  const {token}=await call('/auth/login',creds);assert.ok(token);
  const session=await call('/auth/me',null,token);
  assert.equal(session.user.email,creds.email);
  const load=await call('/cities/coimbatore/load?name=Coimbatore');
  console.log('CHECK load',load.city_name,load.roads,load.bbox,load.boundary_metadata?.bbox);
  assert.equal(load.roads,57218);
  const geo=await call('/api/cities/coimbatore/geojson?clipped=true');
  const road=geo.features[0].properties,rid=encodeURIComponent(road.id);
  for(const route of ['road-conditions/'+rid,'roads/engineering-cross-section/'+rid,'damage-fusion/'+rid,'roads/'+rid+'/validation','roads/'+rid+'/observations','roads/'+rid+'/observability','roads/'+rid+'/evidence','roads/'+rid+'/timeline','risk-explainability/'+rid,'scientific-validation','models/all/provenance','observability','verified-road-surveys']){
    const value=await call('/api/cities/coimbatore/'+route);
    if(value.road_id)assert.equal(value.road_id,road.id);
    if(route==='verified-road-surveys')assert.ok(Array.isArray(value.records));
    if(route.endsWith('/observability')||route.endsWith('/timeline'))assert.equal(value.road_name,road.road_name);
  }
  assert.equal((await request('/api/map-route-name?lat=94&lon=0')).code,400);
  if(!process.env.GOOGLE_MAPS_API_KEY)assert.equal((await request('/api/map-route-name?lat=11&lon=77')).code,503);
  console.log('CHECK roads',geo.features.length);
assert.equal(geo.municipal.source,57203);
assert.ok(geo.features.every(f=>f.properties.length_meters>0));
assert.equal(geo.municipal.clipped,455);
assert.equal(geo.features.length,load.roads);
  assert.ok(geo.features.length>10000);
  await call('/emergency/facilities?city_id=coimbatore');
  await call('/city/analysis?city_id=coimbatore');
  await call('/city/analysis?city_id=mumbai',null,null,409);
  const roads=await call('/city/coimbatore/roads/search?q=Sivananda');
  console.log('CHECK search',roads.total_matches);
  assert.ok(roads.total_matches>0);
  const city=ready.sort((a,b)=>a.total_roads-b.total_roads)[0].id;
  const location=await call('/cities/'+city+'/load');
  const result=await call('/cities/'+city+'/disaster',{hazard:'Flood',intensity:0.35,seed:91});
  assert.equal(result.hazard?.toLowerCase(),'flood');
  assert.ok(Number.isFinite(result.affected_edges) || Array.isArray(result.affected_edges));
  console.log('CHECK simulation',result.hazard,typeof result.affected_edges);
  const budget=await call('/city/optimize',{city_id:city,budget:0,hazard:'Flood',boundary_hash:location.boundary_metadata?.sha256||location.boundary_metadata?.boundary_hash});
  assert.equal(budget.repaired_roads_count,0);
  const plan=await call('/city/optimize',{city_id:city,budget:50000000,hazard:'Flood'});
  assert.ok(plan.cost_spent>=0 && plan.cost_spent<=50000000);
  assert.equal(plan.cost_spent+plan.remaining_budget,50000000);
  assert.equal(plan.repaired_roads_count,plan.repair_report.length);
  console.log('CHECK plan',plan.repaired_roads_count,plan.cost_spent);
  const queued=await call('/api/cities/'+city+'/simulations',{hazard:'Flood',intensity:.35,seed:91,mode:'deterministic',rainfall_mm:120,rainfall_duration_hrs:8},null,202);
  assert.ok(queued.job_id);
  for(let step=0;step<90;step++){
    await new Promise(resolve=>setTimeout(resolve,350));
    const job=await call('/api/simulations/'+queued.job_id);
    if(job.status==='FAILED') throw new Error(job.error||'worker job failed');
    if(job.status==='COMPLETED'){
      assert.ok(job.result?.edge_updates?.length);
      assert.ok(Number.isFinite(job.result.recovery_plan?.summary?.total_estimated_cost_inr));
      console.log('CHECK worker',job.result.edge_updates.length);
      return;
    }
  }
  throw new Error('job did not finish');
};
const timer=setTimeout(()=>{console.error('FAIL timeout');process.exit(2)},180000);
try{await run();console.log('CHECK PASS')}catch(err){console.error('FAIL',err);process.exitCode=1}
finally{clearTimeout(timer);rmSync(dir,{recursive:true,force:true});process.exit(process.exitCode||0)}
