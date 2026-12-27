import {useEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowRight, ArrowUpRight, ArrowUp, Building2, MapPinned, Route, Pause, Play, Plus, Minus, Waypoints, Activity, Layers, ShieldAlert, Wrench} from 'lucide-react';
import {Brand} from '../components/Atlas';
import {CityCard, Header, useNetworks, useSaved, format} from '../components/CityLibrary';
import {ResilioIntro} from '../components/motion/ResilioIntro';
import {MaskedLineReveal, ShimmerHeadline} from '../components/motion/KineticText';
import {SpotlightBentoCard} from '../components/motion/SpotlightBentoCard';
import {ParticleSphereGlobe} from '../components/motion/ParticleSphereGlobe';
import {MagneticButton} from '../components/motion/MagneticButton';
import {ScrollProgressBar} from '../components/motion/ScrollEffects';

type Props = {
  onVisitWebsite:()=>void; onFilePetition:()=>void; onSelectCity:(id:string,name:string)=>void;
  signedIn:boolean; onSignIn:()=>void
};

// All luminous paths share the photograph's coordinates. Gaps in the paths
// let traffic disappear below the overpasses instead of crossing the deck.
const lanes = [
  'M450 850 C700 636 784 538 959 313 Q1104 118 1284 -16',
  'M544 848 C762 646 868 545 1034 300 Q1194 88 1324 -16',
  'M1111 264 C1170 158 1265 107 1394 103 C1578 97 1697 243 1695 391 C1694 543 1561 694 1395 692 C1266 691 1144 605 1109 498 C1082 423 1085 340 1111 264Z',
  'M1111 221 C1186 108 1307 68 1415 74 C1594 87 1739 207 1741 395 C1744 593 1588 729 1395 733 C1222 732 1086 618 1066 427',
  'M802 859 Q978 664 1228 740 L1448 786',
  'M841 635 Q974 520 1144 663',
  'M1508 785 Q1580 806 1637 857',
  'M1611 709 C1828 571 1840 318 1745 212 Q1695 118 1741 -10'
];
function Interchange(){
  return <svg aria-hidden="true" className="aerial" viewBox="0 0 1859 846" preserveAspectRatio="xMidYMid slice">
    <image href="/interchange.png" width="1859" height="846"/>
    <g fill="none" strokeLinecap="round">
      {lanes.map((d,i)=><g key={d} className={i%2?'tail-light':'head-light'}>
        {[0,1].map(j=><path key={j} d={d} pathLength="1000" strokeDasharray={j?'3 242 1 754':'17 450 6 527'}
          strokeWidth={j?3.1:2.1} style={{animationDelay:-(i*1.734+j*3.58)+'s',animationDuration:(i===2?10:i===3?11:i<2?7:4)+j*.45+'s'}}/>)}
      </g>)}
    </g>
  </svg>
}

const steps=[
  ['Explore a road network','Open a city and search for a road. Select a segment to see its geometry, condition score and available supporting data.'],
  ['Simulate a disruption','Open Scenario, choose a hazard and set its intensity. Run the simulation to see which roads could close and how access might change.'],
  ['Plan repairs','Choose a budget in the Scenario drawer. Compare the estimated costs and modelled gains for selected roads, then export the plan.']
];

const capabilities=[
  {tag:'01 / Graph Topology',title:'City-Scale Road Graphs',desc:'Inspect full municipal road connectivity, chokepoints, and detour geometry directly on vector maps.',icon:Layers},
  {tag:'02 / Multi-Hazard',title:'Cascade Stress Testing',desc:'Simulate flood, heat, seismic, and compound shocks across critical arteries and emergency corridors.',icon:ShieldAlert},
  {tag:'03 / Routing',title:'Live Dispatch Resilience',desc:'Compare baseline versus disrupted hospital and shelter accessibility as conditions evolve.',icon:Activity},
  {tag:'04 / Adaptation',title:'Budgeted Repair Plans',desc:'Prioritize upgrades by resilience gain per rupee and export structured engineering recommendations.',icon:Wrench}
];

function GuideArt({step}:{step:number}){
  const road='M-20 277C117 276 150 174 290 178S433 260 640 160';
  return <div className="guide-art" aria-hidden="true">
    <svg viewBox="0 0 620 384" fill="none">
      <defs>
        <pattern id="blocks" width="112" height="94" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)">
          <rect width="111" height="93" stroke="#473932" strokeWidth="2"/>
          <path d="M0 40H112M70 0V40M34 40V94" stroke="#3a2d27" strokeWidth="1"/>
          <rect x="7" y="7" width="55" height="26" fill="#2c221e" rx="4"/>
          <rect x="42" y="47" width="62" height="38" fill="#332722" rx="4"/>
        </pattern>
      </defs>
      <rect width="620" height="384" fill="url(#blocks)"/>
      <path d="M420 -10C438 102 303 279 332 398" stroke="#523124" strokeWidth="56"/>
      <path d="M80 -30L294 425M190 414L545 -32" stroke="#6b5043" strokeWidth="5"/>
      <path d={road} stroke="#141110" strokeWidth="32"/>
      <path d={road} stroke="#4e4038" strokeWidth="23"/>
      <path d={road} stroke="#e5d8cb" strokeDasharray="8 10" strokeWidth="1.8"/>
      <g key={step}>
        <path className="draw-route" d={step===1?'M-20 277C117 276 150 174 290 178L382 72 489 28 543 197 640 160':road}
          stroke="#e85d35" strokeWidth="5" pathLength="1" strokeDasharray="1" strokeLinejoin="round"/>
        {step===1?<g><circle cx="385" cy="195" r="49" fill="#f59e0b" opacity=".23"/><circle cx="385" cy="195" r="19" fill="#fbbf24"/><path d="M375 195h20" stroke="#141110" strokeWidth="5"/></g>:
          (step===2?[125,287,493]:[287]).map(x=><g key={x} transform={'translate('+x+' '+(x===125?241:x===287?178:207)+')'}>
            <circle className="ping" r="28" fill="#e85d35" opacity=".32"/><circle r="15" fill="#141110" stroke="#e85d35" strokeWidth="3"/>
            {step===2?<path d="M-7 0l5 5 9-10" stroke="#e85d35" strokeWidth="3"/>:<circle r="7" fill="#e85d35"/>}
          </g>)}
      </g>
    </svg>
    <small>Illustration &nbsp; / &nbsp; 0{step+1}</small>
  </div>
}

export default function EntryPage({onVisitWebsite,onFilePetition,signedIn,onSignIn,onSelectCity}:Props){
  const {ready,state,feedback}=useNetworks();
  const {saved,toggle}=useSaved();
  const [step,setStep]=useState(0);
  const [replayCount,setReplayCount]=useState(0);
  const [paused,pause]=useState(false);
  const [visible,show]=useState(true);
  const mainRef=useRef<HTMLElement>(null);
  const top=useRef<HTMLElement>(null);
  const guide=useRef<HTMLElement>(null);
  useEffect(()=>{
    const observer=new IntersectionObserver(entries=>show(entries[0].isIntersecting));
    if(top.current)observer.observe(top.current);
    return ()=>observer.disconnect();
  },[]);
  const featured=['coimbatore','coastal_mumbai','cyber_bangalore','techno_hyderabad'];
  const rank=(id:string)=>featured.includes(id)?featured.indexOf(id):100;
  const first=[...ready].sort((a,b)=>rank(a.id)-rank(b.id)).slice(0,4);
  const states=new Set(ready.flatMap(c=>c.state&&c.state!=='India'?[c.state]:[]));
  const measures=[
    [Building2,ready.length,'City networks'],
    [Route,ready.every(c=>c.total_roads!=null)?ready.reduce((s,c)=>s+(c.total_roads||0),0):undefined,'Road segments'],
    [MapPinned,states.size,'States & UTs']
  ] as const;
  const toGuide=()=>guide.current?.scrollIntoView({block:'start'});
  const home=()=>top.current?.scrollIntoView({block:'start'});
  return <main ref={mainRef} className="grove home-page">
    <ResilioIntro replayToken={replayCount}/>
    <ScrollProgressBar containerRef={mainRef} color="linear-gradient(90deg, #dc6b38, #f2b494)"/>
    <section ref={top} className="hero-scene" data-still={paused||!visible}>
      <Interchange/>
      <Header active="overview" home={home} cities={onVisitWebsite} guide={toGuide} request={onFilePetition} account={onSignIn} accountLabel={signedIn?'Workspace':'Sign in'}/>
      <div className="hero-copy">
        <div className="kicker"><span className="signal-dot"/>Urban resilience simulator</div>
        <h1>
          <MaskedLineReveal lines={['How resilient']} staggerMs={80}/>
          <span>is <em><ShimmerHeadline style={{backgroundImage:'linear-gradient(110deg, #dc6b38 18%, #f7f4ef 48%, #ee9b70 72%, #dc6b38 95%)'}}>your city?</ShimmerHeadline></em></span>
        </h1>
        <p>Explore road networks across India, simulate natural hazards and see where repairs could make the biggest difference.</p>
        <div className="hero-actions">
          <MagneticButton strength={8} className="primary" onClick={onVisitWebsite}>
            Explore cities <ArrowUpRight size={21}/>
          </MagneticButton>
          <button className="quiet" onClick={toGuide}><span><ArrowDown size={17}/></span>How it works</button>
        </div>
      </div>
      <div className="census">
        {measures.map(([Icon,n,label])=><div key={label}>
          <Icon strokeWidth={1.6} aria-hidden="true"/><span><b key={n}>{state==='ready'?format(n):'—'}</b>{label}</span>
        </div>)}
        <button className="pause-road" aria-label={paused?'Play traffic animation':'Pause traffic animation'} onClick={()=>pause(p=>!p)}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>
      </div>
    </section>
    <section className="highlights block">
      <div className="section-top"><h2>Featured cities</h2><button className="inline-link" onClick={onVisitWebsite}>View all cities <ArrowRight size={19}/></button></div>
      {feedback||<div className="city-grid">{first.map((city,i)=><CityCard key={city.id} city={city} index={i} saved={saved.includes(city.id)} toggle={toggle} onOpen={()=>onSelectCity(city.id,city.name)}/>)}</div>}
      {state==='ready'&&!ready.length&&<p>No prepared city networks are available.</p>}
    </section>
    <section className="bento-band" aria-label="Platform capabilities">
      <div className="kicker"><span className="signal-dot"/>Interactive Digital Twin</div>
      <div className="section-top" style={{marginTop:10,marginBottom:8}}>
        <h2>Built for <em>urban stress testing.</em></h2>
      </div>
      <div className="bento-layout">
        <div className="bento-grid">
          {capabilities.map(({tag,title,desc,icon:Icon})=>(
            <SpotlightBentoCard key={tag} spotlightColor="rgba(220, 107, 56, 0.16)" style={{background:'#1b1918',border:'1px solid rgba(245,238,228,0.12)'}}>
              <div className="bento-card-inner">
                <Icon size={20} color="#dc6b38" aria-hidden="true"/>
                <small>{tag}</small>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            </SpotlightBentoCard>
          ))}
        </div>
        <div className="bento-globe-panel">
          <ParticleSphereGlobe
            height={360}
            pointCount={440}
            color="#dc6b38"
            highlightColor="#f7e6da"
            speed={0.28}
            ariaLabel="Interactive rotating particle globe representing connected urban resilience networks"
          />
          <div className="bento-globe-meta">
            <span>Network Mesh · Live</span>
            <small>Drag globe to inspect</small>
          </div>
        </div>
      </div>
    </section>
    <section className="guide-section block" ref={guide}>
      <div><div className="kicker"><Waypoints size={18}/>How it works</div>
        <h2>From roads to <em>repairs.</em></h2>
        {steps.map(([heading,body],i)=><div className="guide-step" key={heading}>
          <button onClick={()=>setStep(i)} aria-expanded={step===i} aria-controls={'guide-'+i}><small>0{i+1}</small>{heading}{step===i?<Minus size={19}/>:<Plus size={19}/>}</button>
          <div id={'guide-'+i} data-open={step===i} aria-hidden={step!==i}><p>{body}</p></div>
        </div>)}
        <button className="primary" onClick={onVisitWebsite}>Choose a city <ArrowUpRight size={19}/></button>
      </div>
      <GuideArt step={step}/>
    </section>
    <footer className="grove-footer"><Brand/><p>Scenario estimates are for exploration only.</p><button onClick={()=>setReplayCount(c=>c+1)}>Replay intro</button><button onClick={onFilePetition}>Request a city <ArrowUpRight size={17}/></button><button aria-label="Back to top" onClick={home}><ArrowUp size={20}/></button></footer>
  </main>
}
