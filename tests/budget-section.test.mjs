import test from 'node:test';
import assert from 'node:assert/strict';
import {allocate,initialBudget,rateOf,toCrore,budgetRows} from '../frontend/src/utils/repairBudget.ts';
import {fitSection,stations,strip,sectionSize} from '../frontend/src/utils/roadMesh.ts';

const rows=[.8,.5,.2,.2].map((km,i)=>({km,id:String(i)}));
const config={crore:'0.1',work:'custom',rate:'1000000'};
test('budget excludes unaffordable work, preserves priorities and balances rupees',()=>{
  const p=allocate(rows,config);
  assert.equal(p.budget,1000000);
  assert.deepEqual(p.segments.map(r=>r.funded),[true,false,true,false]);
  assert.equal(p.spent+p.remaining,p.budget);
  assert.equal(p.spent+p.gap,p.total);
  assert.deepEqual(p.tiers,[800000,1300000,1700000]);
  const complete=allocate(rows,{...config,crore:toCrore(p.total)});
  assert.equal(complete.count,4);
  assert.equal(complete.gap,0);
});
test('units convert once, zero stays zero, invalid rates return no allocation',()=>{
  assert.equal(rateOf(initialBudget),4500000);
  assert.equal(allocate(rows,{...initialBudget,crore:'0'}).spent,0);
  for(const rate of ['','0','-1','NaN'])assert.equal(allocate(rows,{...config,rate}),null);
  assert.equal(allocate(rows,{...config,crore:'-2'}),null);
});
test('only current scenario candidates are priced and retain segment identifiers',()=>{
  const roads=['a','b','c'].map((id,i)=>({properties:{id,simulation:{is_closed:i===0}},geometry:{coordinates:[[77,11],[77,11.003]]}}));
  const input={scenario:{hazard:'Flood'},classes:[0,1,2],value:[0,0,30],count:3};
  assert.deepEqual(budgetRows(roads,input).map(r=>r.id),['c']);
  assert.deepEqual(budgetRows(roads,null).map(r=>r.id),['a']);
});
const line=Array.from({length:101},(_,d)=>({d,point:[77+d/111195,0],v:d*10,hit:d>50}));
test('section follows a clipped window at start, centre and end, including sub-metre roads',()=>{
  for(const [d,start,end] of [[0,0,36],[60,42,78],[100,64,100]]){
    const a=stations(line,d);
    assert.equal(a[0].d,start);assert.equal(a.at(-1).d,end);
    assert.ok(Math.abs(a.at(-1).x-a[0].x-36)<1e-6);
    assert.ok(a.every(p=>Math.abs(Math.hypot(p.nx,p.nz)-1)<1e-7));
    assert.ok(Math.abs(a.at(-1).depth-end*.01)<1e-7);
  }
  assert.equal(stations([line[0],{...line[1],d:.2}],0).at(-1).d,.2);
  assert.deepEqual(stations([],0),[]);
});
test('slab faces have valid indices and a closed manifold, widths use supplied metadata',()=>{
  const path=stations(line,50),mesh=strip(path,-3.5,3.5,0,-.2),edges=new Map();
  assert.equal(mesh.xyz.length,path.length*12);
  assert.ok(mesh.xyz.every(Number.isFinite));
  for(let j=0;j<mesh.triangles.length;j+=3){
    const tri=mesh.triangles.slice(j,j+3);
    tri.forEach((v,k)=>{
      assert.ok(v>=0&&v<mesh.xyz.length/3);
      const key=[v,tri[(k+1)%3]].sort().join(',');
      edges.set(key,(edges.get(key)??0)+1);
    });
  }
  assert.ok([...edges.values()].every(n=>n===2));
  assert.equal(sectionSize({width_m:9,lanes:2}).width,9);
  assert.equal(sectionSize({lanes:4}).width,14);
  assert.equal(sectionSize({}).recorded,false);
});

test('3D home framing makes room for narrow screens and multiple lanes',()=>{
  const path=stations(line,50);
  assert.ok(fitSection(path,7,.75)>fitSection(path,7,2));
  assert.ok(fitSection(path,21,2)>fitSection(path,7,2));
  assert.ok(Number.isFinite(fitSection(path,7,1)));
});
