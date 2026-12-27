import assert from 'node:assert/strict';
import test from 'node:test';
import {scenarioUpdates,compareScreens,roadColor,roadPalette,overlay,priorities,profile,corridor,formatExposure} from '../frontend/src/utils/roadStudy.ts';
import {routesAtPoint} from '../backend-ts/engine/road_names.js';
import {accepted} from '../backend-ts/engine/surveys.js';
import {computeProvenanceHash} from '../backend-ts/road_observation_provenance.js';
import {assess,packRoads,pixel} from '../backend-ts/engine/terrain_screen.ts';

const zoom=12,size=256*2**zoom,[x,y]=pixel(77,11,zoom),west=Math.floor(x)-10,north=Math.floor(y)-10;
const ll=(a,b=10)=>[(west+a+.5)/size*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(north+b+.5)/size)))*180/Math.PI];
const road=(id,a,b,name='East Road',row=10)=>({properties:{id,road_name:name},geometry:{coordinates:[ll(a,row),ll(b,row)]}});
const grid={west,north,width:21,height:21,zoom,z:new Float32Array(441).fill(100),cell:38};
const s={hazard:'Flood',rain:100,hours:2,cn:100,drain:0,threshold:150,friction:30,saturation:.7,
  lat:ll(10)[1],lon:ll(10)[0],depth:10,magnitude:6,wind:16,radius:1,solar:800,temperature:35,albedo:.1};
const roads=[road('left',2,8),road('centre',8,12),road('right',18,12),road('distant',1,2,'East Road',5)];
const packed=packRoads(roads),run=(hazard,o={},g=grid)=>assess(g,packed,{...s,hazard,...o},true);

test('one condition scale including unobserved scanned roads, roughness and closure',()=>{
  for(const [p,i] of [[{},6],[{rci:null},6],[{rci:90},0],[{smoothness:'good'},1],[{smoothness:'bad'},3],
    [{rci:72,failure_probability:.5},3],[{is_closed:true},5],[{rci:25},4]])assert.equal(roadColor(p),roadPalette[i]);
  const a=run('Flood',{threshold:75});
  assert.equal(overlay({},a,0),roadPalette[3]);
  assert.equal(overlay({is_closed:true},a,0),roadPalette[5]);
  assert.equal(overlay({smoothness:'good'},run('Flood'),0),roadPalette[1]);
});
test('corridor joins reversed neighbours, excludes namesakes and stops at forks',()=>{
  const c=corridor(roads,roads[1]);assert.deepEqual(c.parts.map(p=>p.i),[0,1,2]);
  assert.deepEqual(c.parts[2].path[1],ll(18));
  const fork=corridor([...roads,road('fork',12,13)],roads[1]);
  assert.equal(fork.forks,1);assert.equal(fork.parts.length,2);
  const unnamed=[road('a',1,2,'Unnamed Road'),road('b',2,4,'Unnamed Road')];
  assert.equal(corridor(unnamed,unnamed[0]).parts.length,1);
});
test('3D samples vary with the actual cell. Shortlist contains only exposed segments',()=>{
  const pool={...grid,z:grid.z.slice()};pool.z[220]=94;
  const a=run('Flood',{},pool);
  const samples=profile(corridor(roads,roads[1]).parts,pool,a);
  assert.ok(samples.some(r=>r.z===94&&r.hit&&r.v>=150));
  assert.ok(samples.some(r=>r.z===100&&!r.hit&&r.v<150));
  assert.deepEqual(priorities(a),[1]);
  assert.deepEqual(priorities(run('Flood',{rain:0})),[]);
  assert.equal(formatExposure(null,a),'Unavailable');
  assert.ok(profile(corridor(roads,roads[1]).parts).every(r=>r.v===null&&r.z===null));
  assert.ok(samples.every((r,i)=>!i||samples[i-1].d<=r.d));
});
test('identical storm totals expose limited drainage under a burst',()=>{
  assert.equal(run('Flood',{drain:60}).value[1],0);
  assert.ok(run('Flood',{drain:60,burst:1}).value[1]>0);
  assert.throws(()=>run('Flood',{burst:2}));
});
test('cohesion stabilizes shallow soils more strongly than deep soils',()=>{
  const slope={...grid,z:grid.z.map((_,i)=>100+38*(i%21))};
  const factor=depth=>run('Landslide',{cohesion:3,soilDepth:depth},slope).value[0];
  assert.ok(factor(1)>factor(2)&&factor(2)>run('Landslide',{},slope).value[0]);
});
test('shaking gain depends on bedrock intensity',()=>{
  const ratio=d=>run('Earthquake',{depth:d,weakGain:2,strongGain:1}).value[0]/run('Earthquake',{depth:d}).value[0];
  assert.ok(ratio(100)>ratio(3));assert.equal(ratio(3),1);
});
test('cyclone translation reverses stronger side with heading',()=>{
  const wind=heading=>run('Cyclone',{translation:10,heading}).value;
  assert.ok(wind(0)[2]>wind(0)[0]);assert.ok(wind(180)[2]<wind(180)[0]);
});
test('fire footprint respects orientation and sorts smallest equivalent radius first',()=>{
  const fire=heading=>run('Wildfire',{heading,aspect:4,threshold:.12});
  assert.ok(fire(90).flagged>fire(0).flagged);
  assert.equal(priorities(fire(90))[0],1);
});
test('shade and higher reflectance reduce equilibrium temperature',()=>{
  assert.ok(run('Heatwave',{shade:.5}).value[0]<run('Heatwave').value[0]);
  assert.ok(run('Heatwave',{albedo:.5}).value[0]<run('Heatwave').value[0]);
});
test('retain Google route alternatives without promoting unrelated addresses',()=>{
  const candidate=n=>({types:['route'],address_components:[{types:['route'],long_name:n}]});
  assert.deepEqual(routesAtPoint({results:[candidate('A'),candidate('A'),candidate('B'),{...candidate('C'),types:['locality']}]}),['A','B']);
  assert.deepEqual(routesAtPoint({results:[]}),[]);
});
test('reject inferred, test, malformed or future field observations',()=>{
  const row={road_id:'a',observation_id:'o',source_provider:'test',source_dataset:'test',source_record_id:'r',source_url:'https://example.org',
    latitude:11,longitude:77,is_test_fixture:false,observed_at:'2025-01-01',retrieved_at:'2025-01-02',source_verification_status:'VERIFIED',
    ground_truth_type:'DIRECT_OBSERVED',pothole_count:1,depth_status:'MEASURED',depth_measured_mm:12};
  row.provenance_hash=computeProvenanceHash(row);
  assert.equal(accepted(row),true);
  for(const change of [{depth_measured_mm:-1},{is_test_fixture:true},{ground_truth_type:'SIMULATED'},{observed_at:'2100-01-01'},{latitude:12}])
    assert.equal(accepted({...row,...change}),false);
});

test('same-network comparison ignores unknowns and separates threshold changes',()=>{
  const before=run('Flood'),after=run('Flood',{threshold:40});
  after.classes[0]=0;
  assert.deepEqual(compareScreens(before,after),{added:3,removed:0,unknown:1,unchanged:0,changed:['threshold 150 to 40']});
  assert.equal(compareScreens(before,run('Wildfire')),null);
});

test('experimental fire and heat road updates keep source IDs and respect open segments',()=>{
  const [fire]=scenarioUpdates({wildfire_result:{affected_roads:[{road_id:'a',exposure_level:'CLOSED'}]}});
  const [cold,hot]=scenarioUpdates({heatwave_result:{road_impacts:[{road_id:'b',thermal_risk:'OPEN'},{road_id:'c',pavement_hazard:true}]}});
  assert.equal(fire.id,'a');assert.equal(fire.is_closed,true);
  assert.equal(cold.is_affected,false);assert.equal(hot.is_affected,true);
  assert.equal(roadColor({rci:98,simulation:hot}),roadPalette[4]);
  assert.equal(scenarioUpdates({}),null);
});
