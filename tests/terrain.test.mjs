import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,packRoads,pixel,runoffMm,floodSpeed,methods} from '../backend-ts/engine/terrain_screen.ts';
import {municipalGraph} from '../backend-ts/engine/municipal_graph.js';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

const zoom=12,size=256*2**zoom,[x,y]=pixel(77,11,zoom),west=Math.floor(x)-10,north=Math.floor(y)-10;
const ll=(a,b)=>[(west+a+.5)/size*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(north+b+.5)/size)))*180/Math.PI];
const line=(a,b,c,d)=>({polyline:[ll(a,b),ll(c,d)]});
const grid={west,north,width:21,height:21,zoom,z:new Float32Array(441).fill(100),cell:38};
const s={hazard:'Flood',rain:100,hours:2,cn:100,drain:0,threshold:150,friction:30,saturation:.7,
  lat:ll(10,10)[1],lon:ll(10,10)[0],depth:10,magnitude:6,wind:16,radius:1,solar:800,temperature:35,albedo:.1};
const roads=[line(3,10,17,10),line(3,3,17,3)];
const pool={...grid,z:grid.z.slice()};pool.z[220]=90;
test('TR-55 and drainage remove water before routing',()=>{
  assert.equal(runoffMm(0,85),0);
  assert.ok(Math.abs(runoffMm(100,80)-50.539)<.01);
  assert.equal(floodSpeed(300),0);
  assert.ok(floodSpeed(10)>floodSpeed(100));
  const dry=assess(pool,packRoads(roads),{...s,drain:50});
  assert.deepEqual([...dry.value],[0,0]);
});
test('low ground in middle of a polyline, invariant to road order',()=>{
  const a=assess(pool,packRoads(roads),s),b=assess(pool,packRoads(roads.toReversed()),s);
  assert.deepEqual([...a.value],[...b.value].reverse());
  assert.deepEqual([...a.classes],[2,1]);
  assert.equal(a.low[0],90);
  assert.equal(a.high[0],100);
  assert.ok(a.steep[0]>0);
});
test('structures and missing coverage stay unassessed',()=>{
  const a=assess(grid,packRoads([{...roads[0],is_bridge:true},{...roads[0],is_tunnel:true},line(-1,11,8,11)]),s);
  assert.equal(a.unknown,3);
  assert.throws(()=>assess({...grid,z:grid.z.map(()=>NaN)},packRoads(roads),s));
});
test('steep saturated soil and flat terrain differ',()=>{
  const steep={...grid,z:grid.z.map((_,i)=>38*(i%21))},p={...s,hazard:'Landslide',threshold:1};
  assert.equal(assess(grid,packRoads(roads),p).flagged,0);
  const a=assess(steep,packRoads(roads),p);
  assert.equal(a.flagged,2);
  assert.equal(a.steep[0],45);
});
test('all six screens are deterministic and respond to physical inputs',()=>{
  const run=(hazard,opt={})=>assess(pool,packRoads(roads),{...s,hazard,threshold:methods[hazard].limit,...opt});
  const random=Math.random;
  try {
    Math.random=()=>{throw Error('random assignment');};
    for(const h of Object.keys(methods)){
      assert.deepEqual(run(h),run(h));
      assert.equal(run(h).unknown,0);
    }
    assert.ok(run('Earthquake').value[0]>run('Earthquake',{depth:20}).value[0]);
    assert.ok(run('Heatwave').value[0]>run('Heatwave',{solar:0}).value[0]);
    assert.equal(run('Cyclone',{wind:0}).value[0],0);
    assert.equal(run('Wildfire',{threshold:.1}).flagged,1);
  } finally {Math.random=random;}
});
const ring=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
const boundary={type:'Polygon',coordinates:[ring(77,11,.14,.1),ring(77.05,11.04,.01,.02)]};
const edges=[
  {id:'across',highway:'residential',polyline:[[76.95,11.05],[77.2,11.05]]},
  {id:'outside',highway:'residential',polyline:[[76.8,11],[76.9,11]]},
  {id:'inside',highway:'service',polyline:[[77.02,11.02],[77.03,11.02]]}
];
test('a road crossing a hole is split without creating a shortcut',()=>{
  const g=municipalGraph(edges,{},boundary);
  assert.equal(g.edges.length,3);
  assert.equal(Object.keys(g.nodes).length,6);
  assert.equal(g.stats.outside,1);
  assert.throws(()=>municipalGraph([{id:'bad'}],{},boundary));
});
test('new city provisioning saves the same clipped network for both views',async()=>{
  const base=path.resolve('backend-ts'),orig=process.cwd();
  fs.mkdirSync(path.join(base,'.cache'),{recursive:true});
  const tmp=fs.mkdtempSync(path.join(base,'.cache','test-city-')),dir=path.join(tmp,'backend-ts');
  try{
    fs.cpSync(path.join(base,'engine'),path.join(dir,'engine'),{recursive:true,filter:f=>fs.statSync(f).isDirectory()||f.endsWith('.js')});
    fs.writeFileSync(path.join(dir,'package.json'),'{"type":"module"}');
    for(const d of ['city_display_snapshots','municipal_polygons_cache','city_packages','city_snapshots'])fs.mkdirSync(path.join(dir,d));
    process.chdir(dir);
    const {CityProvisioningPipeline:P}=await import(pathToFileURL(path.join(dir,'engine/city_provisioning_pipeline.js')));
    const data={city_id:'test_ground',official_name:'Test Ground',state:'Tamil Nadu',country:'India',admin_level:8,boundary_geojson:boundary,
      road_network:{edges:[...edges,{...edges[2],id:'walk',highway:'footway'},{...edges[2],id:'private',access:'private'}],nodes:{}}};
    const result=await P.provisionCity(data);
    assert.ok(result.success,result.reason);
    const display=JSON.parse(gunzipSync(fs.readFileSync('city_display_snapshots/test_ground.geojson.gz')));
    const {CitySnapshotService:C}=await import(pathToFileURL(path.join(dir,'engine/city_snapshot_service.js')));
    const graph=C.getSimulationGraph('test_ground');
    assert.equal(display.features.length,3);
    assert.deepEqual(display.features.map(f=>f.properties.id),graph.edges.map(e=>e.id));
    assert.deepEqual(display.features.map(f=>f.geometry.coordinates),graph.edges.map(e=>e.polyline));
    assert.ok(!display.features.some(f=>['walk','private','outside'].includes(f.properties.id)));
  }finally{
    process.chdir(orig);
    fs.rmSync(tmp,{recursive:true,force:true});
  }
});


test('Terrarium samples decode signed elevations and reject absent tiles',async()=>{
  const {fetchGrid}=await import('../frontend/src/utils/terrainGrid.ts');
  const bytes=new Uint8Array(256*256*4);
  for(let i=0;i<bytes.length;i+=4)bytes.set([127,255,128,255],i);
  const bounds=[77,11,77.01,11.01];
  const field=await fetchGrid(bounds,async()=>bytes);
  assert.ok(field.z.every(v=>v===-.5));
  await assert.rejects(fetchGrid(bounds,async()=>new Uint8Array(bytes.length)),/missing cells/);
  await assert.rejects(fetchGrid(bounds,async()=>{throw Error('offline');}),/unavailable/);
});
test('timeout response is subdivided, shared ways merged, missing nodes rejected',async()=>{
  const {OSMOverpassRoadProvider}=await import('../backend-ts/engine/geospatial_providers.js');
  const {RoadParserEngine}=await import('../backend-ts/engine/road_parser.js');
  const {default:axios}=await import('../backend-ts/node_modules/axios/index.js');
  const original=axios.get;
  const elements=[{type:'way',id:900,nodes:[1,2],tags:{highway:'service'}},
    {type:'node',id:1,lat:11,lon:77},{type:'node',id:2,lat:11.005,lon:77.005}];
  let calls=0;
  try{
    axios.get=async()=>({data:++calls===1?{elements,remark:'timeout'}:{elements}});
    const graph=await new OSMOverpassRoadProvider().loadRoads('test_ground',[77,11,77.1,11.1]);
    assert.equal(calls,5);
    assert.equal(graph.edges.length,1);
    assert.equal(graph.edges[0].condition_source,'MODEL_DEFAULT');
    assert.throws(()=>RoadParserEngine.parseMunicipalNetwork('test_ground',elements.slice(0,2)),/Missing nodes/);
  }finally{axios.get=original;}
});
