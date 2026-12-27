import { useId, useMemo } from 'react';

// A miniature illustration, deliberately independent of municipal data.
// Units are in the local tile plane. Project each floor along the z axis.
const project = (x: number, y: number, z = 0) =>
  [410 + (x + y - 420) * .92, 320 + (y - x) * .515 - z].map(n => +n.toFixed(2)).join(',');
const plane = 'matrix(.92 -.515 .92 .515 23.6 320)';

function district() {
  let seed = 831;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const features: { depth: number, shape: string }[] = [];
  const face = (points: string[], color: string) =>
    '<polygon fill="' + color + '" points="' + points.join(' ') + '"/>';
  function block(x: number,y: number,w: number,d: number,z: number,h: number, colors: string[]) {
    const a = (dx:number,dy:number,dh:number) => project(x+dx,y+dy,z+dh);
    return face([a(0,0,0),a(0,d,0),a(0,d,h),a(0,0,h)],colors[0]) +
      face([a(0,d,0),a(w,d,0),a(w,d,h),a(0,d,h)],colors[1]) +
      face([a(0,0,h),a(0,d,h),a(w,d,h),a(w,0,h)],colors[2]);
  }
  const stone = ['#c6cdd1','#8d9ca8','#fffef7'];
  const glass = ['#6c899b','#354d61','#e3eaed'];
  const tree = (x:number,y:number) => {
    const h = random()*6 + 5;
    const [cx,cy] = project(x,y).split(',').map(Number);
    features.push({ depth:y-x, shape:
      `<g transform="translate(${cx} ${cy})"><ellipse cx="3" rx="${h*.86}" ry="3" fill="#203228" opacity=".25"/><path d="M0 0v-7" stroke="#455741" stroke-width="1.6"/>
      <ellipse cy="-${h}" rx="${h*.68}" ry="${h*.86}" fill="${random()>.5?'#547763':'#779265'}"/><ellipse cx="-1.5" cy="-${h+2}" rx="${h*.48}" ry="${h*.56}" fill="#c5d98b" fill-opacity=".53"/></g>` });
  };
  for (const x of [8,87,250,333]) for (const y of [9,91,262,343]) {
    const park = (x===87 && y===262) || (x===250 && y===91) || (x===333 && y===343);
    if (park) {
      for (let i=0;i<22;i++) tree(x+random()*58,y+random()*56);
      continue;
    }
    for (const u of [x,x+34]) for (const v of [y,y+33]) {
      if(random()<.19) {tree(u+10,v+14);tree(u+19,v+21);continue}
      const w=18+random()*11, d=16+random()*11;
      const height = 10 + Math.round(random() * (y<170 ? (x>200?112:64) : 24));
      const color = random()>.7 ? glass : stone;
      let shape=block(u,v,w,d,0,height,color);
      for(let k=5;k<height-2;k+=5) {
        const p=(a:number,b:number)=>project(u+a,v+b,k);
        shape+=`<path d="M${p(0,2)}L${p(0,d-2)} M${p(2,d)}L${p(w-2,d)}" fill="none" stroke="${color===glass?'#d0e1e7':'#536779'}" opacity=".63" stroke-width="2" stroke-dasharray="${height>60?'24 1':'3 1.6'}"/>`;
      }
      shape+=block(u+4,v+3,w*.42,d*.4,height,3,stone);
      if(height>74) shape+=block(u+6,v+6,2,2,height,14,glass);
      features.push({depth:v-u,shape});
    }
    for(let i=0;i<5;i++) tree(x+random()*61,y+61);
  }
  return features.sort((a,b)=>a.depth-b.depth).map(f=>f.shape).join('');
}

export default function StreetModel({ mode=0, paused=false }: {mode?:number; paused?:boolean}) {
  const id = useId().replace(/[^\w-]/g,'');
  const buildings = useMemo(district,[]);
  const route='M0 213 H104 C156 213 162 192 215 192 S290 213 329 213 H420';
  const paths=['M0 78 H420','M0 333 H420','M77 0 V420','M325 0 V420','M210 0 V420'];
  return <svg className={'street-model mode-'+mode+(paused?' paused':'')} viewBox="0 0 820 610" fill="none" aria-hidden="true">
    <defs>
      <pattern id={id+'r'} width="13" height="9" patternUnits="userSpaceOnUse"><path d="M0 6h6M9 3h3" stroke="#d4f8ff" strokeWidth="1" opacity=".48"/></pattern>
      <pattern id={id+'a'} width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 0h5v10H0z" fill="#f9faf7"/></pattern>
    </defs>
    <path d="M24 330L410 541L796 330L796 345L410 566L24 345Z" fill="#8493a0"/>
    <path d="M24 320L410 536L796 320V339L410 555L24 339Z" fill="#c8cfd3"/>
    <path d="M410 536L796 320V339L410 555Z" fill="#9eabb4"/>
    <path d="M24 329L410 545L796 329" stroke="#fefefb" strokeWidth="2"/>
    <g transform={plane}>
      <rect width="420" height="420" fill="#e3e6df"/>
      <path d="M146 0H245V420H146Z" fill="#adc799"/>
      <path d="M0 153H420V259H0Z" fill="#9bb991"/>
      <path d="M0 163H420V249H0Z" fill="#e7eddd"/>
      <path d="M0 167H420V245H0Z" fill="#70adc4"/>
      <path d="M0 167H420V245H0Z" fill={'url(#'+id+'r)'}/>
      {paths.map((d,i)=><g key={d}>
        <path d={d} stroke="#f6f4ed" strokeWidth={i===4?37:19}/>
        <path d={d} stroke="#596572" strokeWidth={i===4?32:14}/>
        <path d={d} stroke="white" strokeDasharray="5 4" strokeWidth="1"/>
        <path d={d} className="traffic" stroke={i%2?'#ff6735':'#fff'} strokeWidth="3.6" strokeDasharray="8 83 7 32 10 69" transform={i<2?'translate(0 4)':'translate(-4 0)'}/>
      </g>)}
      {[77,210,325].map(x=>[78,333].map(y=><g key={x+'-'+y} transform={'translate('+x+' '+y+')'}>
        <rect x={x===210?-16:-7} y="-7" width={x===210?32:14} height="14" fill="#596572"/>
        <path d="M-6 -11H6 M-6 11H6" stroke="white" strokeWidth="4" strokeDasharray="1 1"/>
      </g>))}
      <path d="M197 249 C190 277 149 294 133 320 M224 145 Q250 160 296 145" stroke="#fff" strokeWidth="4"/>
      <path d={route} stroke="#243f50" opacity=".34" strokeWidth="49" transform="translate(0 9)"/>
    </g>
    {mode===1&&<g transform={plane}>
      <g className="surge">
        <path fill="#497e97" opacity=".8" d="M0 139Q56 147 99 136T224 141T420 124V279Q335 299 209 273T0 290Z"/>
        {[153,172,230,259].map((y,i)=><path key={y} d={'M0 '+y+' q45 -12 87 0 t87 0 t87 0 t87 0 t87 0'} stroke="#a7deef" strokeWidth="2.2" strokeDasharray="15 5 3 37" style={{animationDelay:-i*.67+'s'}}/>)}
      </g>
    </g>}
    <g dangerouslySetInnerHTML={{__html:buildings}}/>
    {[17,62,118,170,260,315,366,406].map(x=><path key={x} d={'M'+project(x,213,0)+'v-32'} stroke="#7a8991" strokeWidth="10"/>)}
    <g transform="translate(0 -28)">
      <g transform={plane}>
        <path d={route} stroke="#85919c" strokeWidth="51" transform="translate(-5 5)"/>
        <path d={route} stroke="#fff" strokeWidth="51"/>
        <path d={route} stroke="#313d48" strokeWidth="47"/>
        {[-21,-11,11,21].map(offset=><path key={offset} d={route} transform={'translate(0 '+offset+')'} stroke="#f1f5f4" strokeWidth="1.15" strokeDasharray={Math.abs(offset)===11?'6 5':'none'}/>)}
        <path key={mode} className="route-line survey-line" pathLength="1" d={route} strokeWidth="5"/>
        {mode===2&&<g>
          <path className="survey-line" pathLength="1" d="M116 204 Q153 201 189 186T277 195" stroke="#38ac89" strokeWidth="7"/>
          {[107,127,147,167,187,207,227,247,267,287].map((x,i)=>
            <g key={x} transform={'translate('+x+' '+(196-Math.sin(i*.31)*21)+')'}>
              <path d="M-4 3h8L0-7Z" fill="#ff642d" stroke="#48260f" strokeWidth=".65"/><path d="M-2 0H2" stroke="white" strokeWidth="1.5"/>
            </g>)}
        </g>}
        <path d={route} className="flow" stroke="white" strokeWidth="2" strokeDasharray="22 110"/>
        {[-16,-6,6,16].map((offset,i)=><g key={offset} transform={'translate(0 '+offset+')'}>
          <path className={'cars '+(offset>0?'reverse':'')} style={{animationDelay:-i*2.41+'s'}} d={route} stroke={i%2?'#faf9f5':'#ffad51'} strokeWidth="5.8" strokeDasharray="11 62 14 103 10 88 18 114"/>
        </g>)}
      </g>
      <g key={mode} className="beacons">
        {(mode===0?[[96,213],[320,213]]:mode===1?[[151,206],[248,194]]:[[66,213],[228,192],[352,213]]).map(([x,y])=>
          <g key={x} transform={'translate('+project(x,y)+')'}>
            <ellipse className="ring" rx="23" ry="13" strokeWidth="2"/>
            <ellipse rx="13" ry="7" fill="white"/><ellipse rx="9" ry="5" className="pin"/>
            <path d="M0 -6V-47" stroke="#1a2630" strokeWidth="1.5" strokeDasharray="3 2"/>
            <circle cy="-51" r="8" className="pin" stroke="white" strokeWidth="3"/>
          </g>)}
        {mode===1 && <g transform="translate(431 62)"><path d="M0 0L-29 49H29Z" stroke="#fff" strokeWidth="3" fill="#e54823" strokeLinejoin="round"/><path d="M0 16V31M0 35V40" stroke="white" strokeWidth="5"/></g>}
      </g>
    </g>
  </svg>;
}
