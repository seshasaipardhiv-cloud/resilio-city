import {useEffect,useMemo,useRef,useState} from 'react';
import {Wallet,ArrowUpRight,Download,SlidersHorizontal} from 'lucide-react';
import {meaning} from '../utils/roadStudy';
import {allocate,budgetRows,initialBudget,rateOf,toCrore,units,recommendation,rankingNote,type Settings,type PriorityMode} from '../utils/repairBudget';
import type {Assessment} from '../../../backend-ts/engine/terrain_screen.ts';
import './repair.css';
import {volumeSize,type ReportInput} from '../utils/budgetReport';
import {methods} from '../../../backend-ts/engine/terrain_screen.ts';

const money=(n:number)=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2});
const crore=(n:number)=>'₹'+(n/1e7).toFixed(2)+' Cr';
const distance=(n:number)=>n>=1?n.toFixed(2)+' km':Math.round(n*1000)+' m';
type Controls={settings:Settings;change:(v:Settings)=>void};

const PRIORITY_MODES:Record<PriorityMode,string>={
  composite:'Risk + Severity + Traffic',
  risk:'Hazard Risk & Failure Prob',
  severity:'Damage Severity & RCI Loss',
  traffic:'Traffic & Corridor Class'
};

export function BudgetControls({settings:s,change}:Controls){
  const rate=rateOf(s);
  return <div className="rc-budget-controls">
    <label>Budget · ₹ crore<input type="number" min="0" step="any" value={s.crore}
      onChange={e=>change({...s,crore:e.target.value})}/></label>
    <input type="range" aria-label="Budget slider in crore" min="0" step="any" max={Math.max(100,Number(s.crore)||0)}
      value={s.crore||0} onChange={e=>change({...s,crore:String(+Number(e.target.value).toFixed(2))})}/>
    <label>Work allowance<select value={s.work} onChange={e=>change({...s,work:e.target.value as Settings['work']})}>
      {Object.entries(units).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      <option value="custom">Custom rate</option>
    </select></label>
    {s.work==='custom'?<label>Custom ₹ / km<input type="number" min="0" step="any" value={s.rate}
       onChange={e=>change({...s,rate:e.target.value})}/></label>:
      <small>{money(rate)} / km · Project estimate. Choose a custom rate for local prices.</small>}
  </div>;
}

export default function RepairPlan({assessment:a,roads,hazard,open,settings,change,cityId}:{
  assessment:Assessment|null;roads:any[];hazard:string;open:(i:number)=>void;cityId?:string;
} & Partial<Controls>){
  const [local,edit]=useState(initialBudget);
  const s=settings??local,set=change??edit;
  const [priorityMode,setPriorityMode]=useState<PriorityMode>('composite');
  const [filter,view]=useState('all'),[limit,more]=useState(6);
  const rows=useMemo(()=>budgetRows(roads,a,priorityMode),[a,roads,priorityMode]);
  const plan=useMemo(()=>allocate(rows,s),[rows,s]);
  const [target,aim]=useState(50),[part,choose]=useState(0);
  const [busy,pending]=useState(false),[failure,error]=useState(false);
  const worker=useRef<Worker|null>(null);
  useEffect(()=>()=>worker.current?.terminate(),[]);
  const rec=useMemo(()=>plan?recommendation(plan,target):null,[plan,target]);
  const full=useMemo(()=>plan?recommendation(plan,100):null,[plan]);
  if(!rows.length)return <p className="ground-disclaimer">No affected segments with matching road IDs. No repairs proposed.</p>;
  function exportPDF(){
    if(!plan||busy)return;
    error(false);pending(true);
    const input:ReportInput={city:(cityId||'City').replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase()),hazard,
      scenario:a?'Terrain threshold '+a.scenario.threshold+' '+methods[hazard].unit:'Experimental scenario',
      work:s.work==='custom'?'Custom allowance':units[s.work],target,part,plan,
      priorityModeLabel:PRIORITY_MODES[priorityMode],
      generated:new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'})};
    const stop=(failed:boolean)=>{worker.current?.terminate();worker.current=null;pending(false);error(failed);};
    try{
      const task=new Worker(new URL('../utils/budget.worker.ts',import.meta.url),{type:'module'});
      worker.current=task;
      task.onmessage=({data})=>{
        if(!(data instanceof Uint8Array)){stop(true);return;}
        const el=document.createElement('a');
        el.href=URL.createObjectURL(new Blob([Uint8Array.from(data)],{type:'application/pdf'}));
        el.download=(cityId||'city')+'-'+hazard+'-'+target+'pct-budget'+(rows.length>volumeSize?'-part-'+(part+1):'')+'.pdf';
        document.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(el.href),10000);
        stop(false);
      };
      task.onerror=()=>stop(true);
      task.onmessageerror=()=>stop(true);
      task.postMessage(input);
    }catch{stop(true);}
  }
  function download(){
    if(!plan)return;
    const data={cityId,hazard,priorityMode:PRIORITY_MODES[priorityMode],recommendation:rec,repairEverything:full,ranking:rankingNote,scenario:a?.scenario,scope:'Inspection candidates. Confirm damage before work.',
      action:meaning[hazard][1],work:s.work,currency:'INR',rateUnit:'INR/km',...plan};
    const el=document.createElement('a');
    el.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    el.download=(cityId||'city')+'-'+hazard+'-budget-plan.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1000);
  }
  const shown=plan?.segments.filter(r=>filter==='all'||r.funded===(filter==='funded'))??[];
  const coverageTargets=[25,50,75,100];
  return <section className="rc-budget" aria-label="Repair planning">
    <h3><Wallet size={17}/> Budget plan</h3>
    <p>{hazard} · {rows.length.toLocaleString()} priority segments</p>

    <label className="rc-sort-label">
      <span><SlidersHorizontal size={12}/> Prioritize by</span>
      <select aria-label="Prioritization method" value={priorityMode} onChange={e=>setPriorityMode(e.target.value as PriorityMode)}>
        {(Object.entries(PRIORITY_MODES) as [PriorityMode,string][]).map(([k,label])=>
          <option key={k} value={k}>{label}</option>)}
      </select>
    </label>

    {plan&&rec&&full&&<div className="rc-target">
      <label htmlFor="rc-target">Repair target <strong>{target}%</strong></label>
      <input id="rc-target" type="range" min="0" max="100" step="1" value={target} onChange={e=>aim(+e.target.value)}/>
      <small>Recommended for {target}% coverage</small>
      <strong aria-live="polite">{money(rec.amount)}</strong>
      <small>{crore(rec.amount)} · {rec.count.toLocaleString()} segments · {distance(rec.km)} ({rec.actual.toFixed(1)}%)</small>
      <div className="rc-full-callout">
        <small>Repair everything (100%)</small>
        <b>{money(full.amount)} · {crore(full.amount)}</b>
      </div>
      <button className="rc-export" onClick={()=>set({...s,crore:toCrore(rec.amount)})}>Apply {target}% budget</button>
    </div>}

    {plan&&<>
      <div className="rc-big"><strong>{money(plan.spent)}</strong> allocated</div>
      <div className="rc-bar"><i style={{width:(plan.budget?Math.min(100,plan.spent/plan.budget*100):0)+'%'}}/></div>
      <dl>{[['Available budget',money(plan.budget)],['Unspent',money(plan.remaining)],['All candidates (100%)',money(plan.total)],
        ['Unfunded work',money(plan.gap)],['Segments funded',plan.count+' / '+rows.length],
        ['Length funded',distance(plan.covered)+' / '+distance(plan.km)]].map(([label,value])=>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}

    <details open={!plan}><summary>Edit budget &amp; rate</summary><BudgetControls settings={s} change={set}/></details>

    {!plan?<p role="alert">Enter a nonnegative budget and a positive rate.</p>:<>
      <p>{s.work==='custom'?'Custom':units[s.work]} · {money(plan.rate)} / km</p>
      <div className="rc-tiers">{coverageTargets.map(pctVal=>{
        const recPct=recommendation(plan,pctVal);
        const label=pctVal===100?'Repair everything · 100%':pctVal+'% coverage';
        return <button key={pctVal} aria-pressed={target===pctVal&&plan.budget===recPct.amount}
          onClick={()=>{aim(pctVal);set({...s,crore:toCrore(recPct.amount)});}}>
          <span>{label}</span><b>{money(recPct.amount)}</b></button>;
      })}</div>
      <small>Targets fund whole segments in priority order. Percentages reflect affected road length; segments exceeding remaining budget are skipped.</small>
      {rows.length>volumeSize&&<label>PDF road list
        <select value={part} onChange={e=>choose(+e.target.value)}>
          {Array.from({length:Math.ceil(rows.length/volumeSize)},(_,k)=><option value={k} key={k}>Ranks {k*volumeSize+1} to {Math.min(rows.length,(k+1)*volumeSize)}</option>)}
        </select></label>}
      <button className="rc-export" disabled={busy} onClick={exportPDF}><Download size={15}/> {busy?'Preparing PDF…':'Export formatted PDF'}</button>
      {failure&&<p role="alert">PDF unavailable. Try again or download all road data.</p>}
      <small>{rankingNote}</small>
      <p>{meaning[hazard][1]} Verify damage before committing funds.</p>
      <div className="rc-title"><strong>Road costs</strong>
        <select aria-label="Funding status" value={filter} onChange={e=>{view(e.target.value);more(6);}}>
          <option value="all">All</option><option value="funded">Funded</option><option value="pending">Unfunded</option>
        </select></div>
      {shown.slice(0,limit).map(r=><button key={r.i} className="rc-item" onClick={()=>open(r.i)}>
        <strong>{r.rank}. {r.name} <ArrowUpRight size={13}/></strong>
        <span className="rc-priority" data-urgent={r.band>=2}>{r.priority} · Score {r.priorityScore} · {r.basis}</span>
        <small>{r.trafficLabel} ({r.trafficSource}) · {distance(r.km)} · {r.reason}</small>
        <span>{money(r.cost)} <b data-paid={r.funded}>{r.funded?'Funded':'Unfunded'}</b></span>
      </button>)}
      {!shown.length&&<p>No matching segments.</p>}
      {shown.length>limit&&<button onClick={()=>more(limit+20)}>Show more roads</button>}
      <button onClick={download}>Download all road data (JSON)</button>
    </>}
  </section>;
}
