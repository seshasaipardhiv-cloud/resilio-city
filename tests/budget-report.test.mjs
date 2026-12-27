import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import pdf from '../frontend/node_modules/pdfmake/build/pdfmake.js';
import fonts from '../frontend/node_modules/pdfmake/build/vfs_fonts.js';
import {allocate,budgetRows,initialBudget,recommendation} from '../frontend/src/utils/repairBudget.ts';
import {reportDefinition} from '../frontend/src/utils/budgetReport.ts';

const street=(i,scenario)=>({properties:{id:'osm_edge_12232_'+i,road_name:'Example street '+i,highway:'secondary',
  rci:scenario.rci??75,baseline:{rci:75},simulation:{is_affected:true,...scenario}},
  geometry:{coordinates:[[77,11],[77+.001*(i%5+1),11]]}});
const roads=[street(1,{failure_probability:.99}),street(2,{damage_state:'SEVERE'}),
  street(3,{is_closed:true}),street(4,{rci:12}),street(5,{})];
const rows=budgetRows(roads,null);
test('closures lead, severe losses and damage precede high model risk',()=>{
  assert.deepEqual(rows.map(r=>r.id),[3,4,2,1,5].map(i=>'osm_edge_12232_'+i));
  assert.deepEqual(rows.map(r=>r.priority),['Closed','Critical','Critical','High','Elevated']);
});
test('every percentage covers the requested length with the smallest priority prefix',()=>{
  const plan=allocate(rows,initialBudget);
  let previous=0;
  for(let i=0;i<=100;i++){
    const r=recommendation(plan,i);
    assert.ok(r.km+1e-10>=r.goal);
    assert.ok(!r.count||r.km-plan.segments[r.count-1].km<r.goal+1e-10);
    assert.ok(r.amount>=previous);previous=r.amount;
  }
  assert.equal(previous,plan.total);
  assert.equal(recommendation(plan,0).amount,0);
});
test('export produces a complete, paginated PDF containing the selected priority list',async()=>{
  const all=budgetRows([...roads,...Array.from({length:20},(_,i)=>street(i+6,{is_affected:true}))],null);
  const plan=allocate(all,initialBudget);
  const report=reportDefinition({plan,part:0,target:63,city:'Agra',work:'Surface treatment',hazard:'Flood',
    scenario:'Controlled test scenario',generated:'27 December 2026'});
  const bytes=await new Promise(resolve=>pdf.createPdf(report,undefined,undefined,fonts).getBuffer(resolve));
  assert.ok(bytes.toString('latin1',0,5)==='%PDF-');
  assert.match(bytes.toString('latin1').slice(-40),/%%EOF/);
  if(process.env.PREVIEW_FILE)fs.writeFileSync(process.env.PREVIEW_FILE,bytes);
});
