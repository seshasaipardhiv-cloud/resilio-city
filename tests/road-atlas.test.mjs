// Run with Node 24+ from the project root. The checks exercise pure functions
// and route handlers without opening a port, persisting data or contacting APIs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
function section(source, from, to) {
  const start=source.indexOf(from);
  const end=source.indexOf(to,start+from.length);
  assert.ok(start>=0 && end>start, 'Source boundary changed at '+from);
  return source.slice(start,end);
}
const moduleOf = source => import('data:text/javascript;charset=utf-8,'+
  encodeURIComponent(stripTypeScriptTypes(source,{mode:'strip'})));
const gis = await moduleOf(section(read('frontend/src/utils/gis_pipeline.ts'),'export function isValidCoord','export class ThreeGISRendererEngine'));
const colors = await moduleOf(section(read('frontend/src/pages/MapView.tsx'),'type Color =','const SVC_COLORS')+'\nexport { roadColor, riskText };');
const backend=read('backend-ts/server.ts');
const handlers=["app.get('/cities',","app.get('/city/analysis',","app.get(['/city/emergency-services',"]
  .map(prefix=>section(backend,prefix,'\n});')+'\n});').join('\n');
const snapshotRoutes=await moduleOf(`
  const routes={};
  const app={get:(path,fn)=>routes[Array.isArray(path)?path[2]:path]=fn};
  const CITY_OSM_CONFIG={a:{name:'Example'}}, EXTENDED_CITY_META={};
  const directoryIds=()=>Object.keys(CITY_OSM_CONFIG);
  const normalizeCityId=id=>id;
  const activeCity={city_id:'a',edges:[],sim_history:[],emergency_services:[]};
  let metadata;
  const DisplaySnapshotService={getDisplayMetadata:()=>metadata};
  const CitySnapshotService={getCityMetadata:()=>null};
  ${handlers}
  export function request(path,query={},fixture=null) {
    metadata=fixture;
    let code=200,body;
    const res={json:x=>body=x,status:s=>{code=s;return res},setHeader:()=>{}};
    routes[path]({params:{},query},res);
    return {code,body};
  }
`);

test('blank metadata never invents a survey or city score',()=>{
  const [city]=snapshotRoutes.request('/cities').body;
  assert.equal(city.last_survey,null);
  assert.equal(city.avg_rci,null);
  assert.equal(city.cache_status,'unavailable');
});
test('the baseline distinguishes zero, missing and placeholder values',()=>{
  const request = fixture=>snapshotRoutes.request('/city/analysis',{},fixture).body;
  assert.equal(request(null).average_rci,null);
  const m={total_roads:0,baseline_metrics:{mean_rci:0,critical_corridors_count:0}};
  assert.equal(request(m).average_rci,0);
  assert.equal(request(m).critical_roads,0);
  assert.equal(request({...m,raw_sha256:'STREAM_HEADER_FALLBACK'}).average_rci,null);
});
test('named city mismatch cannot return another city’s analysis or facilities',()=>{
  for(const path of ['/city/analysis','/emergency/facilities'])assert.equal(snapshotRoutes.request(path,{city_id:'b'}).code,409);
});
test('GIS corrects transposed vertices without changing input and drops bad interior vertices',async()=>{
  const features=[[[13,80],[13.2,80.2]],[[80,13],[NaN,13],[80.2,13.3]],[[80,13],[80,13]]]
    .map(coordinates=>({geometry:{type:'LineString',coordinates}}));
  const result=await gis.validateAndProcessGISGraph(features,'example');
  assert.equal(result.validRoads.length,1);
  assert.deepEqual(result.validRoads[0].geometry.coordinates[0],[80,13]);
  assert.deepEqual(features[0].geometry.coordinates[0],[13,80]);
});
test('missing camera bounds are explicit',()=>assert.equal(gis.fitMunicipalCamera(null,null),null));
test('closure and risk override high RCI, missing condition remains separate from zero',()=>{
  assert.deepEqual(colors.roadColor({rci:99,is_closed:true}),[220,20,60,255]);
  assert.deepEqual(colors.roadColor({rci:99,failure_probability:.65}),colors.roadColor({rci:0}));
  assert.notDeepEqual(colors.roadColor({}),colors.roadColor({rci:0}));
  assert.equal(colors.riskText(0),'0%');
  assert.equal(colors.riskText(null),'—');
});

import {municipalMask,municipalRoads} from '../backend-ts/engine/municipal_geometry.ts';
import {missingStreets} from '../frontend/src/utils/nearbyStreets.ts';
const square=(l,b,r,t)=>[[l,b],[r,b],[r,t],[l,t],[l,b]];
const park={type:'Polygon',coordinates:[square(0,0,10,10),square(4,4,6,6)]};
const feature=(coordinates,id='road')=>({geometry:{type:'LineString',coordinates},properties:{id,boundary_status:'OUTSIDE'}});

test('clip outside-to-outside crossings and never connect through municipal holes',()=>{
  const {features,municipal}=municipalRoads([feature([[-1,5],[11,5]]),feature([[4.1,5],[5,5]])],park);
  assert.deepEqual(features.map(f=>f.geometry.coordinates),[[[0,5],[4,5]],[[6,5],[10,5]]]);
  assert.equal(municipal.outside,1);
  assert.equal(municipal.recovered,1);
  assert.equal(new Set(features.map(f=>f.properties.id)).size,2);
  assert.ok(features.every(f=>f.properties.length_meters>0 && f.properties.boundary_status==='CROSSING_BOUNDARY'));
});

test('split a chord with both endpoints inside a concave city',()=>{
  const mask=municipalMask({type:'Polygon',coordinates:[[[0,0],[6,0],[6,6],[4,6],[4,2],[2,2],[2,6],[0,6],[0,0]]]});
  assert.deepEqual(mask.clip([[1,4],[5,4]]).parts,[[[1,4],[2,4]],[[4,4],[5,4]]]);
});

test('keep collinear streets and discard a tangent or a zero-length line',()=>{
  const mask=municipalMask(park);
  assert.deepEqual(mask.clip([[-1,0],[11,0]]).parts,[[[0,0],[10,0]]]);
  assert.deepEqual(mask.clip([[-1,1],[1,-1]]).parts,[]);
  assert.deepEqual(mask.clip([[1,1],[1,1]]).parts,[]);
});

test('use every polygon and multiline part, keep shared overlaps only once',()=>{
  const shape={type:'MultiPolygon',coordinates:[[square(0,0,2,2)],[square(1,0,3,2)],[square(5,0,7,2)]]};
  const raw=feature([[[0,1],[6,1]],[[6,1],[7,1]]]);
  raw.geometry.type='MultiLineString';
  const result=municipalRoads([raw],shape);
  assert.deepEqual(result.features.map(f=>f.geometry.coordinates),[[[0,1],[1,1],[2,1],[3,1]],[[5,1],[6,1]],[[6,1],[7,1]]]);
  assert.equal(raw.properties.boundary_status,'OUTSIDE');
});

test('find missing spans of partially mapped ways and deduplicate reverse lookups',()=>{
  const mask=municipalMask(park);
  const roads=[feature([[2,5],[1,5]])];
  const incoming=[{id:2,type:'way',tags:{name:'Test'},geometry:[1,2,8,12].map(lon=>({lon,lat:5}))}];
  const added=missingStreets(incoming,mask,roads,[]);
  assert.deepEqual(added.map(f=>f.path),[[[2,5],[4,5]],[[6,5],[8,5],[10,5]]]);
  assert.deepEqual(missingStreets(incoming,mask,roads,added),[]);
});

test('city bounds fit the actual deck.gl canvas with both sidebars visible',()=>{
  for(const width of [320,620,1280]){
    const camera=gis.fitBounds(79.37,13.61,79.46,13.66,width,550);
    assert.ok(512*2**camera.zoom*0.09/360 < width);
    assert.equal(camera.pitch,0);
    assert.equal(camera.bearing,0);
  }
});
