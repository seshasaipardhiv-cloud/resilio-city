import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roadOrigin,distance,nearby,getFacilities} from '../frontend/src/utils/nearbyFacilities.ts';
import {scanCity,extent,tiles} from '../frontend/src/utils/roadCoverage.ts';
import {municipalMask} from '../backend-ts/engine/municipal_geometry.ts';

const road={geometry:{coordinates:[[77,11],[77.001,11],[77.1,11]]},properties:{id:'damaged'}};
test('road point snaps to nearest span and list selection follows distance',()=>{
  const center=roadOrigin(road);
  assert.ok(Math.abs(center[0]-77.05)<1e-8);
  const point=roadOrigin({...road,selectedPosition:[77.085,11.001]});
  assert.ok(distance(point,[77.085,11])<1e-5);
  assert.equal(roadOrigin({properties:{id:1}}),null);
  assert.deepEqual(roadOrigin({properties:{lat:11,lon:76}}),[76,11]);
});
const places=[
  {id:1,type:'node',lat:11,lon:77.012,tags:{amenity:'hospital',name:'H'}},
  {id:2,type:'way',center:{lat:11,lon:77.0121},tags:{healthcare:'hospital',name:'H'}},
  {id:3,type:'relation',center:{lat:11,lon:77.005},tags:{amenity:'police',name:'P'}},
  {id:4,type:'way',center:{lat:11,lon:77.03},tags:{amenity:'fire_station'}},
  {id:5,type:'node',lat:11,lon:78,tags:{amenity:'hospital'}},
  {id:6,type:'node',lat:11,lon:77,tags:{amenity:'clinic'}},
  {id:7,type:'node',lat:11,lon:77,tags:{amenity:'police',disused:'yes'}}
];
test('only in-range facilities of the requested types, ordered and deduplicated',()=>{
  const result=nearby(places,[77,11],5);
  assert.deepEqual(result.map(f=>f.id),['relation/3','node/1','way/4']);
  assert.ok(result[0].km>.54&&result[0].km<.56);
  assert.equal(nearby(places,[77,11],2).length,2);
  assert.equal(nearby(places,[78,11],2)[0].id,'node/5');
});
test('fetch includes all three types, no invented stations on timeout',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const q=opts.body.get('data');
    assert.match(q,/out center;/);
    assert.match(q,/hospital\|fire_station\|police/);
    assert.match(q,/around:5850,11.00,77.00/);
    return Response.json({elements:places});
  });
  const signal=new AbortController().signal;
  assert.equal((await getFacilities([77,11],5,signal)).items.length,3);
  fetch.mock.mockImplementation(async()=>Response.json({elements:places,remark:'timeout'}));
  await assert.rejects(getFacilities([77,11],5,signal,true),/Incomplete/);
});
test('city scan covers multiple tiles, splits holes, excludes private roads and removes duplicates',async t=>{
  const ring=[[77,11],[77.4,11],[77.4,11.1],[77,11.1],[77,11]];
  const mask=municipalMask({type:'Polygon',coordinates:[ring,[[77.15,11.02],[77.2,11.02],[77.2,11.08],[77.15,11.08],[77.15,11.02]]]});
  const bounds=extent([{path:ring}]);
  assert.equal(tiles(bounds).length,2);
  const way={type:'way',id:42,tags:{highway:'service',bridge:'yes'},geometry:[{lon:76.99,lat:11.05},{lon:77.45,lat:11.05}]};
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({elements:[way,...places,{...way,id:44,tags:{highway:'service',access:'private'}}]}));
  let catalog;
  const run=(prev=[])=>scanCity(bounds,mask,[road],prev,new AbortController().signal,()=>{},p=>catalog=p);
  const added=await run();
  assert.equal(fetch.mock.callCount(),2);
  assert.equal(added.length,2);
  assert.equal(catalog.length,places.length);
  assert.ok(added.every(x=>x.bridge&&x.way===42));
  assert.equal(added[0].path[0][0],77);
  assert.ok(Math.abs(added[1].path.at(-1)[0]-77.4)<1e-8);
  assert.deepEqual(await run(added),added);
  fetch.mock.mockImplementation(async()=>Response.json({elements:[way],remark:'partial'}));
  await assert.rejects(run(),/Incomplete/);
});


test('every installed municipal ring is in the planned requests including the Agra edges',async()=>{
  const fs=await import('node:fs');
  const root=new URL('../backend-ts/',import.meta.url);
  let count=0;
  for(const filename of fs.readdirSync(new URL('city_display_snapshots/',root))){
    if(!filename.endsWith('.geojson.gz')||/^(synthetic_|hypothetical_)/.test(filename))continue;
    const id=filename.split('.')[0];
    const data=JSON.parse(fs.readFileSync(new URL('municipal_polygons_cache/'+id+'.json',root)));
    const paths=(data.type==='Polygon'?[data.coordinates]:data.coordinates).flat().map(path=>({path}));
    const boxes=tiles(extent(paths));
    if(id==='agra')assert.equal(boxes.length,1);
    for(const ring of paths)for(const [x,y] of ring.path){
      assert.ok(boxes.some(([w,s,e,n])=>x>=w&&x<=e&&y>=s&&y<=n),id);
    }
    count++;
  }
  assert.ok(count>=51);
});
