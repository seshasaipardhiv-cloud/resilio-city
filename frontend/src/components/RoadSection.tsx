import {useEffect,useMemo,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {Minus,Plus,RotateCcw,Move,Orbit} from 'lucide-react';
import {fitSection,layers,sectionSize,stations,strip,type Station,type RoadSamples} from '../utils/roadMesh';
import './roadSection.css';

function disposeTree(root:THREE.Object3D){
  root.traverse(o=>{
    if(o instanceof THREE.Mesh||o instanceof THREE.LineSegments){
      o.geometry.dispose();
      for(const m of [o.material].flat())m.dispose();
    }
  });
  root.clear();
}
function buildSection(path:Station[],width:number,laneCount:number,position:number,event:boolean,flood:boolean){
  const group=new THREE.Group();
  const decks=layers.map(()=>new THREE.Group());
  group.add(...decks);
  const half=width/2;
  function put(parent:THREE.Group,line:Station[],left:number,right:number,top:number|((p:Station)=>number),bottom:number,color:string,opacity=1){
    const {xyz,triangles}=strip(line,left,right,top,bottom);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geometry.setIndex(triangles);geometry.computeVertexNormals();
    const material=new THREE.MeshStandardMaterial({color,roughness:.89,flatShading:true,side:THREE.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1});
    const mesh=new THREE.Mesh(geometry,material);
    parent.add(mesh);
    return mesh;
  }
  let y=0;
  layers.forEach(({mm,color},i)=>{
    const base=y-mm/1000*4;
    const slab=put(decks[i],path,-half,half,y,base,color);
    const borders=new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry,32),
      new THREE.LineBasicMaterial({color:'#f6ffde',transparent:true,opacity:.28}));
    decks[i].add(borders);
    y=base;
  });
  const surface=decks[0];
  for(const side of [-1,1]){
    const z=side*(half-.25);
    put(surface,path,z-.066,z+.066,.02,.005,'#f4f4d9');
    const curb=side*(half-.07);
    put(surface,path,curb-.07,curb+.07,.07,.01,'#9cabaa');
  }
  for(let lane=1;lane<laneCount;lane++){
    const z=width*lane/laneCount-half;
    for(let j=0;j<path.length-1;j+=11)
      put(surface,path.slice(j,j+6),z-.07,z+.07,.026,.008,laneCount===2?'#ffe5a8':'#fafaf1');
  }
  // Paint a continuous risk stripe only on the samples that meet the threshold.
  if(event)for(let k=1;k<path.length;k++){
    if(path[k].hit)put(surface,path.slice(k-1,k+1),half-.5,half-.34,.045,.025,'#ff673c');
  }
  if(flood&&path.some(p=>p.depth>.001))
    put(surface,path,-half+.15,half-.15,p=>.03+p.depth*4,.028,'#53ceff',.43);
  const closest=path.reduce((a,b)=>Math.abs(b.d-position)<Math.abs(a.d-position)?b:a);
  const pointer=new THREE.Mesh(new THREE.TorusGeometry(.48,.055,10,48),new THREE.MeshBasicMaterial({color:'#d1ff78'}));
  pointer.rotation.x=Math.PI/2;
  pointer.position.set(closest.x,.1+(flood?closest.depth*4:0),closest.z);
  surface.add(pointer);
  return {group,decks};
}

type Controls={zoom:(f:number)=>void;reset:()=>void;home:()=>void};
export function RoadSection({samples,cursor,road,event,flood,fallback}:{
  samples:RoadSamples;cursor:number;road:any;event:boolean;flood:boolean;fallback:()=>void
}){
  const canvas=useRef<HTMLCanvasElement>(null),api=useRef<Controls|null>(null);
  const [separate,split]=useState(true),[pan,move]=useState(false),[spin,orbit]=useState(false);
  const [level,display]=useState(1),[selected,choose]=useState<number|null>(null);
  const [unavailable,fail]=useState(false);
  const {width,lanes,recorded}=sectionSize(road);
  const position=samples[cursor].d;
  const path=useMemo(()=>stations(samples,position),[samples,position]);
  const bounds=useRef({path,width});
  const section=useRef<ReturnType<typeof buildSection>|null>(null);
  const scene=useRef<THREE.Scene|null>(null);
  const update=useRef(()=>{});
  const settings=useRef({separate,pan,spin,selected});
  useEffect(()=>{
    settings.current={separate,pan,spin,selected};
    update.current();
  },[separate,pan,spin,selected]);
  useEffect(()=>{bounds.current={path,width};},[path,width]);
  useEffect(()=>{
    const el=canvas.current;
    if(!el||unavailable)return;
    let renderer:THREE.WebGLRenderer;
    try{renderer=new THREE.WebGLRenderer({canvas:el,antialias:true,alpha:true});}
    catch{fail(true);return;}
    const stage=new THREE.Scene();scene.current=stage;
    const camera=new THREE.PerspectiveCamera(36,1,.04,3000);
    const controls=new OrbitControls(camera,el);
    controls.enableDamping=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.dampingFactor=.115;controls.zoomToCursor=true;controls.zoomSpeed=1.1;
    controls.minPolarAngle=.05;controls.maxPolarAngle=Math.PI*.84;
    controls.screenSpacePanning=true;controls.autoRotateSpeed=1;
    stage.add(new THREE.HemisphereLight(0xf5fffa,0x99b5ca,1.72));
    const key=new THREE.DirectionalLight(0xfff6dc,2.1);key.position.set(-6,14,8);stage.add(key);
    const rim=new THREE.DirectionalLight(0xb4ffd7,1.15);rim.position.set(9,5,-7);stage.add(rim);
    const floor=new THREE.GridHelper(100,100,0x619d72,0x2f6550);floor.position.y=-6.1;
    floor.material.transparent=true;floor.material.opacity=.32;stage.add(floor);
    let frame=0,spread=0,base=48,last=0,initial=true;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const request=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    function draw(){
      frame=0;
      const state=settings.current;
      controls.mouseButtons.LEFT=state.pan?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE;
      controls.touches.ONE=state.pan?THREE.TOUCH.PAN:THREE.TOUCH.ROTATE;
      controls.autoRotate=state.spin;
      const target=state.separate?1:0;
      spread=reduced?target:THREE.MathUtils.lerp(spread,target,.14);
      if(Math.abs(target-spread)<.002)spread=target;
      section.current?.decks.forEach((deck,i)=>{
        deck.position.y=-i*.92*spread;
        deck.visible=state.selected===null||state.selected===i;
      });
      const changed=controls.update();
      const zoom=Math.round(base/controls.getDistance()*10)/10;
      if(zoom!==last){last=zoom;display(zoom);}
      renderer.render(stage,camera);
      if(controls.autoRotate||changed||spread!==target)request();
    }
    function home(){
      base=fitSection(bounds.current.path,bounds.current.width,camera.aspect);
      controls.minDistance=base/24;controls.maxDistance=base*2;
      controls.target.set(0,-2.7,0);
      camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(.61,.63,1).normalize(),base);
      controls.update();request();
    }
    function reset(){move(false);orbit(false);split(true);choose(null);home();}
    function zoom(factor:number){
      const offset=camera.position.clone().sub(controls.target);
      const len=THREE.MathUtils.clamp(offset.length()/factor,controls.minDistance,controls.maxDistance);
      camera.position.copy(controls.target).add(offset.setLength(len));controls.update();request();
    }
    function resize(){
      if(!el||!el.clientHeight||!el.clientWidth)return;
      const oldBase=base;
      camera.aspect=el.clientWidth/el.clientHeight;camera.updateProjectionMatrix();
      base=fitSection(bounds.current.path,bounds.current.width,camera.aspect);
      controls.minDistance=base/24;controls.maxDistance=base*2;
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(el.clientWidth,el.clientHeight,false);
      if(initial){home();initial=false;}else zoom(oldBase/base);
      request();
    }
    api.current={zoom,reset,home};update.current=request;
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    controls.addEventListener('change',request);
    const lost=()=>fail(true);
    el.addEventListener('webglcontextlost',lost);
    return ()=>{
      observer.disconnect();controls.removeEventListener('change',request);controls.dispose();
      el.removeEventListener('webglcontextlost',lost);
      cancelAnimationFrame(frame);api.current=null;update.current=()=>{};scene.current=null;
      if(section.current)stage.remove(section.current.group);
      disposeTree(stage);renderer.dispose();
    };
  },[unavailable]);
  useEffect(()=>{
    const stage=scene.current;
    if(!stage||!path.length)return;
    const obj=buildSection(path,width,lanes??2,position,event,flood);
    section.current=obj;stage.add(obj.group);update.current();
    return ()=>{stage.remove(obj.group);disposeTree(obj.group);section.current=null;};
  },[path,position,width,lanes,event,flood]);
  if(unavailable||!path.length)return <p>3D rendering unavailable. <button onClick={fallback}>Open dotted profile</button></p>;
  return <div className="rs-model">
    <div className="rs-viewport">
      <canvas ref={canvas} tabIndex={0} aria-label="3D road section. Drag to turn, scroll or pinch to zoom, right drag to pan."
        onDoubleClick={()=>api.current?.home()} onKeyDown={e=>{
          if(['+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0')api.current?.reset();else api.current?.zoom(e.key==='-' ? .8 : 1.25);}
        }}/>
      <div className="rs-zoom">
        <button aria-label="Zoom in" onClick={()=>api.current?.zoom(1.4)}><Plus size={16}/></button>
        <output>{level}×</output>
        <button aria-label="Zoom out" onClick={()=>api.current?.zoom(1/1.4)}><Minus size={16}/></button>
        <button aria-label="Reset 3D camera" title="Reset camera" onClick={()=>api.current?.reset()}><RotateCcw size={15}/></button>
      </div>
      <span className="rs-distance">{path[0].d.toFixed(0)} – {path.at(-1)!.d.toFixed(0)} m</span>
    </div>
    <div className="ri-row">
      <button onClick={()=>split(v=>!v)} aria-pressed={separate}>{separate?'Join layers':'Separate layers'}</button>
      <button onClick={()=>move(v=>!v)} aria-pressed={pan}><Move size={14}/> Pan</button>
      <button onClick={()=>orbit(v=>!v)} aria-pressed={spin}><Orbit size={14}/> {spin?'Pause':'Orbit'}</button>
    </div>
    <div className="rs-layers" aria-label="Isolate a pavement layer">{layers.map((layer,i)=>
      <button key={layer.name} aria-pressed={selected===i} onClick={()=>choose(v=>v===i?null:i)}>
        <i style={{background:layer.color}}/>{layer.name}<span>{layer.mm} mm</span></button>)}</div>
    <small>Drag to {pan?'pan':'rotate'} · Scroll or pinch to zoom · Select a layer to isolate it.</small>
    <small>Illustrative paved section · {lanes??2} lanes{lanes?' from road record':' assumed'} · {width.toFixed(1)} m {recorded?'recorded':'assumed'} width. Example depths at 4× scale. Subgrade shows the upper 300 mm only.</small>
    {flood&&<small>Blue shows modeled water depth at 4× scale. Orange marks flagged samples.</small>}
  </div>;
}
