import {RoadSection} from './RoadSection';
import {Expand,Shrink} from 'lucide-react';
import {useEffect,useMemo,useRef,useState} from 'react';
import {distance,flagColor,formatExposure,roadColor,type profile} from '../utils/roadStudy';
import {pixel,methods,type Field,type Assessment} from '../../../backend-ts/engine/terrain_screen.ts';
type Samples=ReturnType<typeof profile>;
type Props={grid?:Field;survey?:{lat:number;lon:number;depth:number|null};samples:Samples;roads:any[];assessment:Assessment|null;cursor:number;select:(k:number)=>void};
const rgb=(c:number[])=>'rgb('+c.slice(0,3).join(',')+')';
const metres=(m:number)=>m>=1000?(m/1000).toFixed(2)+' km':Math.round(m)+' m';

export function RoadScene({samples,grid,survey,roads,assessment:a,cursor,select}:Props){
  const [solid,structure]=useState(true),[wide,expand]=useState(false);
  const initial=useRef(true);
  const canvas=useRef<HTMLCanvasElement>(null);
  const legacy=roads[samples[cursor].i]?.properties?.simulation;
  const [mode,setMode]=useState<'terrain'|'event'|'plan'>(a||legacy?'event':'terrain');
  const [yaw,turn]=useState(0),[zoom,magnify]=useState(1),[pitch,tilt]=useState(.73);
  const max=samples.length-1,focus=samples[cursor],total=samples[max].d;
  const event=mode==='event'&&a,water=event&&a.scenario.hazard==='Flood';
  const {points,span,midZ,exaggeration,low,high}=useMemo(()=>{
    const origin=samples[0].point;
    let low=Infinity,high=-Infinity,x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const points=samples.map(s=>{
      const x=distance(origin,[s.point[0],origin[1]])*Math.sign(s.point[0]-origin[0]);
      const y=(origin[1]-s.point[1])*111195;
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      if(s.z!=null){low=Math.min(low,s.z);high=Math.max(high,s.z);}
      return {x,y};
    });
    for(const p of points){p.x-=(x0+x1)/2;p.y-=(y0+y1)/2;}
    const span=Math.max(5,Math.hypot(x1-x0,y1-y0));
    return {points,span,low,high,midZ:isFinite(low)?(low+high)/2:0,exaggeration:Math.max(1,Math.min(30,Math.floor(.18*span/Math.max(high-low,1))))};
  },[samples]);
  const haveDEM=isFinite(low);
  // Preserve one dot per sampled DEM cell. Never upsample missing relief.
  const terrain=useMemo(()=>{
    if(!grid||!haveDEM)return [];
    const xy=pixel(...samples[0].point,grid.zoom);
    const cx=xy[0]-grid.west-points[0].x/grid.cell,cy=xy[1]-grid.north-points[0].y/grid.cell;
    const radius=Math.max(2,Math.ceil(.82*span/grid.cell)),stride=Math.max(1,Math.ceil(radius/42));
    const dots=[];
    for(let y=Math.max(0,Math.floor(cy-radius));y<Math.min(grid.height,cy+radius);y+=stride)
      for(let x=Math.max(0,Math.floor(cx-radius));x<Math.min(grid.width,cx+radius);x+=stride){
        const z=grid.z[y*grid.width+x];
        if(Number.isFinite(z))dots.push({x:(x+.5-cx)*grid.cell,y:(y+.5-cy)*grid.cell,z});
      }
    return dots;
  },[grid,haveDEM,points,span,samples]);
  const measured=useMemo(()=>{
    if(!survey)return -1;
    const xy:[number,number]=[survey.lon,survey.lat];
    const nearest=samples.reduce((k,s,j)=>distance(s.point,xy)<distance(samples[k].point,xy)?j:k,0);
    return distance(samples[nearest].point,xy)<=20?nearest:-1;
  },[samples,survey]);
  const [rotating,rotate]=useState(false);
  useEffect(()=>{
    if(!rotating||!haveDEM||mode==='plan')return;
    let id=0,prev=performance.now();
    function orbit(t:number){turn(v=>v+Math.min(64,t-prev)*.00023);prev=t;id=requestAnimationFrame(orbit);}
    id=requestAnimationFrame(orbit);
    return ()=>cancelAnimationFrame(id);
  },[rotating,mode,haveDEM]);
  useEffect(()=>{
    if(solid)return;
    const el=canvas.current!,ctx=el.getContext('2d');
    if(!ctx)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame=0;
    const animate=initial.current&&!rotating;
    const render=()=>{
      const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(devicePixelRatio,2);
      el.width=w*dpr;el.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
      const flat=mode==='plan'||!haveDEM;
      const angle=flat?0:yaw,cos=Math.cos(angle),sin=Math.sin(angle);
      const slope=flat?0:pitch;
      const rotated=points.map(({x,y},j)=>{
        const z=samples[j].z;
        return {u:x*cos-y*sin,v:(x*sin+y*cos)*Math.cos(slope)-(z==null?0:z-midZ)*exaggeration*Math.sin(slope)};
      });
      let bx=1,by=1;
      for(const {u,v} of rotated){bx=Math.max(bx,Math.abs(u));by=Math.max(by,Math.abs(v));}
      const scale=Math.min((w-70)/(2*bx),(h-60)/(2*by),Math.min(w,h)*2/span)*zoom;
      const origin=rotated[cursor],bias=1-1/zoom;
      const xy=rotated.map(({u,v})=>[w/2+(u-origin.u*bias)*scale,h/2+(v-origin.v*bias)*scale]);
      const dot=(x:number,y:number,r:number,color:string)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
      };
      const start=performance.now();
      const draw=(now:number)=>{
        const progress=reduced?1:Math.min(1,(now-start)/540);
        ctx.clearRect(0,0,w,h);
        if(!flat){
          ctx.fillStyle='rgba(145,226,181,.23)';
          for(const p of terrain){
            const u=p.x*cos-p.y*sin,v=(p.x*sin+p.y*cos)*Math.cos(slope)-(p.z-midZ)*exaggeration*Math.sin(slope);
            const x=w/2+(u-origin.u*bias)*scale,y=h/2+(v-origin.v*bias)*scale;
            if(x>=0&&x<w&&y>=0&&y<h)ctx.fillRect(x,y,1.6,1.6);
          }
        }
        const limit=Math.ceil(max*(1-(1-progress)**3));
        for(let j=1;j<=limit;j++){
          const s=samples[j],prev=samples[j-1];
          if(s.i!==prev.i)continue;
          const base=roads[s.i]?.properties;
          const c=rgb(event&&s.hit?flagColor(s.v!,event):roadColor(mode==='terrain'?base?.baseline??base:base));
          const [x,y]=xy[j-1],[x1,y1]=xy[j],dx=x1-x,dy=y1-y,len=Math.hypot(dx,dy);
          if(!len)continue;
          const n=Math.max(1,Math.ceil(len/4)),nx=-dy/len,ny=dx/len;
          const lift=water&&s.v!=null?s.v/1000*exaggeration*Math.sin(slope)*scale:0;
          for(let k=0;k<n;k++){
            const px=x+k*dx/n,py=y+k*dy/n;
            if(k===0&&j%4===0&&!flat){
              ctx.fillStyle='rgba(145,225,171,.11)';ctx.fillRect(px,py,1,12);
            }
            for(let b=-2;b<=2;b++)dot(px+nx*b*3,py+ny*b*3,b===0?1.55:1.02,c);
            if(lift>0)dot(px,py-lift,1.3,'#b4efff');
          }
        }
        ctx.font='bold 11px system-ui';ctx.fillStyle='#f0fff6';
        ctx.fillText('A',xy[0][0]-4,xy[0][1]-14);ctx.fillText('B',xy[max][0]-4,xy[max][1]-14);
        if(measured>=0&&survey){
          const [sx,sy]=xy[measured];
          dot(sx,sy,9,'#f5a675');
          ctx.fillStyle='#ffcb9c';
          ctx.fillText(survey.depth==null?'Survey':survey.depth+' mm measured',Math.min(w-125,Math.max(3,sx+8)),Math.max(16,sy-18));
        }
        const [x,y]=xy[cursor];dot(x,y,11,'rgba(200,255,150,.25)');dot(x,y,5,'#ffffff');dot(x,y,3,'#163b2c');
        if(progress<1)frame=requestAnimationFrame(draw);else initial.current=false;
      };
      cancelAnimationFrame(frame);
      draw(!animate||reduced||zoom!==1||yaw!==0||pitch!==.73?start+600:start);
    };
    // Paint immediately while orbiting. Resize observers may be batched across frames.
    if(rotating){render();return ()=>cancelAnimationFrame(frame);}
    const observer=new ResizeObserver(render);observer.observe(el);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);};
  },[solid,cursor,mode,zoom,yaw,pitch,points,midZ,exaggeration,roads,samples,event,span,haveDEM,max,water,terrain,measured,survey,rotating]);
  return <section className="ri-scene" data-wide={wide}>
    <div className="ri-between rs-tabs">
      <div className="ri-row"><button aria-pressed={solid} onClick={()=>{structure(true);rotate(false);if(mode==='plan')setMode('terrain');}}>3D structure</button>
        <button aria-pressed={!solid} onClick={()=>structure(false)}>Dotted route</button></div>
      <button aria-label={wide?'Restore inspector':'Expand 3D view'} title={wide?'Restore inspector':'Expand 3D view'} onClick={()=>expand(!wide)}>{wide?<Shrink size={16}/>:<Expand size={16}/>}</button>
    </div>
    <div className="ri-row">
      {!solid&&<button aria-pressed={mode==='plan'} onClick={()=>{setMode('plan');rotate(false);}}>Top view</button>}
      {(!solid||a||legacy)&&<button aria-pressed={mode==='terrain'} onClick={()=>setMode('terrain')}>Baseline</button>}
      {(a||legacy)&&<button aria-pressed={mode==='event'} onClick={()=>setMode('event')}>{a?.scenario.hazard??'Scenario'}</button>}
      {!solid&&haveDEM&&mode!=='plan'&&<button aria-pressed={rotating} onClick={()=>rotate(v=>!v)}>{rotating?'Pause':'Orbit'}</button>}
      {!solid&&<><button disabled={zoom<=1} onClick={()=>magnify(Math.max(1,zoom/1.5))} aria-label="Zoom out">−</button>
      <button disabled={zoom>=6} onClick={()=>magnify(Math.min(6,zoom*1.5))} aria-label="Zoom in">+</button>
      <button onClick={()=>{rotate(false);magnify(1);turn(0);tilt(.73);}}>Reset</button></>}
    </div>
    {solid?<RoadSection samples={samples} cursor={cursor} road={roads[focus.i]?.properties} event={mode==='event'}
      flood={!!water} fallback={()=>structure(false)}/>:<canvas ref={canvas} aria-label="Mapped road dots. Drag to rotate and tilt. Zoom follows the selected distance." tabIndex={0}
      onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(yaw+(e.key==='ArrowLeft'?-.15:.15));}}}
      onPointerDown={e=>{rotate(false);e.currentTarget.setPointerCapture(e.pointerId);}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){turn(v=>v+e.movementX*.009);tilt(v=>Math.min(1.4,Math.max(.05,v-e.movementY*.006)));}}}/>}
    <div className="ri-between rs-readings"><strong>{metres(focus.d)} / {metres(total)}</strong>
      <span>{focus.z==null?'No elevation':focus.z.toFixed(1)+' m ASL'}</span>
      {event&&<strong>{methods[event.scenario.hazard].label} · {formatExposure(focus.v,event)}</strong>}</div>
    <svg className="ri-profile" viewBox="0 0 600 68" preserveAspectRatio="none" aria-label="Elevation profile with selected position" onClick={e=>{
      const rect=e.currentTarget.getBoundingClientRect(),d=(e.clientX-rect.left)*total/rect.width;
      select(samples.reduce((n,s,j)=>Math.abs(s.d-d)<Math.abs(samples[n].d-d)?j:n,0));
    }}>
      {haveDEM&&samples.map((s,j)=>{
        if(s.z==null)return null;
        const x=s.d*600/(total||1);
        return <line key={j} x1={x} x2={x} y1={62-54*(s.z-low)/Math.max(1,high-low)} y2={68}
          stroke={event&&s.hit?'#ff9961':'#74da94'} strokeWidth={Math.min(25,Math.max(1,660/max))}/>;
      })}
      <line x1={focus.d*600/(total||1)} x2={focus.d*600/(total||1)} y1="0" y2="68" stroke="white" strokeWidth="2"/>
    </svg>
    <input aria-label="Distance along road in metres" type="range" min="0" max={total} step="any" value={focus.d}
      onChange={e=>{const d=e.target.valueAsNumber;select(samples.reduce((n,s,j)=>Math.abs(s.d-d)<Math.abs(samples[n].d-d)?j:n,0));}}/>
    {!solid&&<small>{haveDEM&&mode!=='plan'?'Drag to orbit · '+exaggeration+'× vertical scale':'Plan view'+(!haveDEM?' · Elevation unavailable':'')} · Symbolic width
      {water?' · Ice-white dots show model water level.':''}</small>}
  </section>;
}

export function RoadAerial({
  samples,
  roads,
  assessment: a,
  survey,
  hazard,
}: {
  samples: Samples;
  roads?: any[];
  assessment?: Assessment | null;
  survey?: { lat: number; lon: number; count: number; depth: number | null; at: string; provider: string } | null;
  hazard?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [overlay, setOverlay] = useState<'condition' | 'hazard'>(a ? 'hazard' : 'condition');
  let zoom = 20,
    pts: number[][] = [],
    x0 = 0,
    y0 = 0,
    x1 = 0,
    y1 = 0;
  do {
    zoom--;
    x0 = y0 = Infinity;
    x1 = y1 = -Infinity;
    pts = samples.map((s) => {
      const [x, y] = pixel(...s.point, zoom);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      return [x, y];
    });
  } while ((x1 - x0 > 770 || y1 - y0 > 430) && zoom > 1);
  const x = (x0 + x1) / 2 - 430,
    y = (y0 + y1) / 2 - 260;
  const tiles = [];
  for (let i = Math.floor(x / 256); i * 256 < x + 860; i++)
    for (let j = Math.floor(y / 256); j * 256 < y + 520; j++) {
      tiles.push(
        <image
          key={i + '/' + j}
          href={
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' +
            zoom +
            '/' +
            j +
            '/' +
            i
          }
          x={256 * i - x}
          y={256 * j - y}
          width={256}
          height={256}
          onError={() => setFailed(true)}
        />,
      );
    }

  const surveyXY = survey ? pixel(survey.lon, survey.lat, zoom) : null;
  const hasHazard = Boolean(a);

  return (
    <>
      <div className="ri-between" style={{ marginBottom: 8 }}>
        <div className="ri-row">
          <button
            type="button"
            aria-pressed={overlay === 'condition'}
            onClick={() => setOverlay('condition')}
          >
            Live condition
          </button>
          {hasHazard && (
            <button
              type="button"
              aria-pressed={overlay === 'hazard'}
              onClick={() => setOverlay('hazard')}
            >
              {hazard || 'Hazard'} exposure
            </button>
          )}
        </div>
        <small style={{ color: '#b8aca0' }}>
          {survey ? `Survey pin: ${survey.count} potholes` : 'No matched live survey pin'}
        </small>
      </div>
      <svg viewBox="0 0 860 520" aria-label="Mapped alignment colored by live condition on satellite imagery">
        {tiles}
        {/* Outer dark halo for sharp readability over satellite imagery */}
        <polyline
          points={pts.map(([u, v]) => [u - x, v - y].join(',')).join(' ')}
          stroke="rgba(18,17,16,0.78)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Per-segment live condition or hazard exposure coloring */}
        {samples.slice(1).map((s, idx) => {
          const prev = samples[idx];
          if (s.i !== prev.i) return null;
          const base = roads?.[s.i]?.properties;
          const col =
            overlay === 'hazard' && a && s.hit
              ? rgb(flagColor(s.v!, a))
              : base
                ? rgb(roadColor(overlay === 'condition' ? base.baseline ?? base : base))
                : '#dc6b38';
          return (
            <line
              key={idx}
              x1={pts[idx][0] - x}
              y1={pts[idx][1] - y}
              x2={pts[idx + 1][0] - x}
              y2={pts[idx + 1][1] - y}
              stroke={col}
              strokeWidth="5"
              strokeLinecap="round"
            />
          );
        })}
        {/* Endpoint labels */}
        {pts.length > 1 && (
          <g fontFamily="Manrope, system-ui, sans-serif" fontSize="11" fontWeight="700">
            <circle cx={pts[0][0] - x} cy={pts[0][1] - y} r="9" fill="#141110" stroke="#f5f2ed" strokeWidth="2" />
            <text x={pts[0][0] - x} y={pts[0][1] - y + 4} textAnchor="middle" fill="#f5f2ed">A</text>
            <circle cx={pts[pts.length - 1][0] - x} cy={pts[pts.length - 1][1] - y} r="9" fill="#141110" stroke="#f5f2ed" strokeWidth="2" />
            <text x={pts[pts.length - 1][0] - x} y={pts[pts.length - 1][1] - y + 4} textAnchor="middle" fill="#f5f2ed">B</text>
          </g>
        )}
        {/* Matched live field survey pothole marker */}
        {survey && surveyXY && (
          <g transform={`translate(${surveyXY[0] - x}, ${surveyXY[1] - y})`}>
            <circle r="13" fill="rgba(220,107,56,0.35)" />
            <circle r="7" fill="#dc6b38" stroke="#fff" strokeWidth="2" />
            <rect x="11" y="-12" width="150" height="24" rx="5" fill="rgba(20,17,16,0.88)" stroke="rgba(220,107,56,0.75)" />
            <text x="19" y="4" fill="#f7f4ef" fontSize="11" fontWeight="600">
              {survey.count} potholes{survey.depth != null ? ` · ${survey.depth} mm` : ''}
            </text>
          </g>
        )}
      </svg>
      <p>
        {failed ? 'Some satellite tiles are unavailable. ' : ''}
        Esri World Imagery &amp; contributors · Road overlay colored by{' '}
        {overlay === 'hazard' ? `${hazard || 'hazard'} exposure` : 'live condition / RCI snapshot'} · Geometry © OpenStreetMap contributors.
      </p>
    </>
  );
}
