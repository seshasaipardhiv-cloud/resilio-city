// Component and control checks for offline builds. Browser layout still requires a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
import {methods} from '../backend-ts/engine/terrain_screen.ts';
const root=fileURLToPath(new URL('../frontend/',import.meta.url));
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {createServer}=await import('../frontend/node_modules/vite/dist/node/index.js');
const vite=await createServer({root,configFile:false,server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',
  optimizeDeps:{noDiscovery:true},oxc:{jsx:{runtime:'automatic'}}});
const render=(Component,props)=>renderToStaticMarkup(React.createElement(Component,props));
const load=name=>vite.ssrLoadModule('/src/components/'+name+'.tsx');
const roads=[{properties:{id:'a',road_name:'Lake Street',rci:73},geometry:{coordinates:[[77,11],[77.002,11]]}}];
const params={road:roads[0],roads,cityId:'coimbatore',nearby:{point:[77,11],radius:5,data:{items:[]}},hazard:'Flood'};
test.after(async()=>vite.close());

test('render all inspector tabs with independent condition and location data',async()=>{
  const {Inspector}=await load('RoadModal');
  for(const [initialTab,fragment] of ['Distance along road','FIELD EVIDENCE','World_Imagery','Nearby emergency services','Check route name'].entries()){
    const html=render(Inspector,{...params,initialTab});
    assert.ok(html.includes(fragment),fragment);
    if(initialTab===0){
      for(const label of ['3D structure','Dotted route','Zoom in','Zoom out','Reset 3D camera','Join layers','Subgrade','Expand 3D view'])assert.ok(html.includes(label),label);
    }
    assert.ok(html.includes('Lake Street')&&html.includes('Close road inspector'));
    assert.doesNotMatch(html,/NaN|RCI 82\.5/,fragment+' '+html.match(/.{0,28}(?:NaN|82\.5).{0,28}/)?.[0]);
  }
});
test('render each hazard control, affected inspector, results and conditional shortlist',async()=>{
  const {Inspector}=await load('RoadModal');
  const {GroundControls,GroundResults}=await load('GroundStudy');
  const {default:Plan}=await load('RepairPlan');
  for(const [hazard,method] of Object.entries(methods)){
    const scenario={hazard,threshold:method.limit,lat:11,lon:77};
    const a={scenario,value:[method.limit],classes:[2],count:1,flagged:1,unknown:0,low:[10],high:[15],steep:[4],runoff:80};
    const study={inspect:0,p:scenario,state:'ready',result:a};
    assert.match(render(GroundControls,{study,center:[77,11]}),/Run simulation/);
    assert.match(render(GroundResults,{study,roads}),/Lake Street/);
    assert.match(render(Inspector,{...params,hazard,assessment:a}),/Flagged/);
    const output=render(Plan,{assessment:a,roads,hazard});
    for(const label of ['Repair planning','Budget plan','Minimum','Balanced','Unspent','Length funded','Lake Street','Export budget PDF','Recommended budget','Apply recommended budget','Repair target'])assert.ok(output.includes(label),label);
    assert.doesNotMatch(render(Plan,{assessment:{...a,classes:[1]},roads,hazard}),/Repair planning/);
  }
});
test('static inventory of button wiring across all React source files',()=>{
  const src=path.join(root,'src'),missing=[];
  let count=0;
  for(const file of readdirSync(src,{recursive:true}).filter(f=>f.endsWith('.tsx'))){
    const tree=ts.createSourceFile(file,readFileSync(path.join(src,file),'utf8'),ts.ScriptTarget.Latest,true);
    function walk(node){
      if((ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node))&&node.tagName.getText()==='button'){
        count++;
        const attrs=node.attributes.getText();
        let ancestor=node.parent;
        while(ancestor&&!ts.isSourceFile(ancestor)&&!(ts.isJsxElement(ancestor)&&ancestor.openingElement.tagName.getText()==='form'))ancestor=ancestor.parent;
        if(!/onClick=|onPointerDown=|onMouseDown=|type=["']submit|disabled\b|\.\.\./.test(attrs)&&!(ancestor&&ts.isJsxElement(ancestor)))missing.push(file+' '+(tree.getLineAndCharacterOfPosition(node.getStart()).line+1));
      }
      ts.forEachChild(node,walk);
    }
    walk(tree);
  }
  console.log(count,'button declarations checked');
  assert.deepEqual(missing,[]);
});

test('dashboard first render at wide and narrow widths has a single toolbar and no premature repairs',async()=>{
  const {default:MapView}=await vite.ssrLoadModule('/src/pages/MapView.tsx');
  try{
    globalThis.matchMedia=()=>({matches:false});
    for(const width of [390,1440]){
      globalThis.window={innerWidth:width,innerHeight:860,matchMedia:globalThis.matchMedia};
      const html=render(MapView,{cityId:'agra',cityName:'Agra',onSwitchCity(){},onBack(){}});
      assert.equal(html.split('More map tools').length,2);
      assert.match(html,/Scan roads/);
      assert.match(html,/Budget settings/);
      assert.doesNotMatch(html,/Repair planning|Budget suggestions|timeline-3d-switcher/);
    }
  }finally{delete globalThis.window;delete globalThis.matchMedia;}
});
