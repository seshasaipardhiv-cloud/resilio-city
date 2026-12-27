import {useMemo,useState} from 'react';
import {Wallet,ArrowUpRight,Download} from 'lucide-react';
import {meaning} from '../utils/roadStudy';
import {allocate,budgetRows,initialBudget,rateOf,toCrore,units,type Settings} from '../utils/repairBudget';
import type {Assessment} from '../../../backend-ts/engine/terrain_screen.ts';
import './repair.css';

const money=(n:number)=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2});
const distance=(n:number)=>n>=1?n.toFixed(2)+' km':Math.round(n*1000)+' m';
type Controls={settings:Settings;change:(v:Settings)=>void};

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
  const [filter,view]=useState('all'),[limit,more]=useState(6);
  const rows=useMemo(()=>budgetRows(roads,a),[a,roads]);
  const plan=useMemo(()=>allocate(rows,s),[rows,s]);
  if(!rows.length)return <p className="ground-disclaimer">No affected segments with matching road IDs. No repairs proposed.</p>;
  function download(){
    if(!plan)return;
    const data={cityId,hazard,scenario:a?.scenario,scope:'Inspection candidates. Confirm damage before work.',
      action:meaning[hazard][1],work:s.work,currency:'INR',rateUnit:'INR/km',...plan};
    const el=document.createElement('a');
    el.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    el.download=(cityId||'city')+'-'+hazard+'-budget-plan.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1000);
  }
  const shown=plan?.segments.filter(r=>filter==='all'||r.funded===(filter==='funded'))??[];
  return <section className="rc-budget" aria-label="Repair planning">
    <h3><Wallet size={17}/> Budget plan</h3>
    <p>{hazard} · {rows.length.toLocaleString()} priority segments</p>
    {plan&&<>
      <div className="rc-big"><strong>{money(plan.spent)}</strong> allocated</div>
      <div className="rc-bar"><i style={{width:(plan.budget?plan.spent/plan.budget*100:0)+'%'}}/></div>
      <dl>{[['Available budget',money(plan.budget)],['Unspent',money(plan.remaining)],['All candidates',money(plan.total)],
        ['Unfunded work',money(plan.gap)],['Segments funded',plan.count+' / '+rows.length],
        ['Length funded',distance(plan.covered)+' / '+distance(plan.km)]].map(([label,value])=>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
    <details open={!plan}><summary>Edit budget &amp; rate</summary><BudgetControls settings={s} change={set}/></details>
    {!plan?<p role="alert">Enter a nonnegative budget and a positive rate.</p>:<>
      <p>{s.work==='custom'?'Custom':units[s.work]} · {money(plan.rate)} / km</p>
      <div className="rc-tiers">{['Minimum','Balanced','Full'].map((name,k)=>
        <button key={name} aria-pressed={plan.budget===plan.tiers[k]} onClick={()=>set({...s,crore:toCrore(plan.tiers[k])})}>
          <span>{name} · {[25,50,100][k]}%</span><b>{money(plan.tiers[k])}</b></button>)}</div>
      <small>Targets use whole segments in priority order. Percentages refer to affected length. Segments that exceed the remaining budget are skipped.</small>
      <p>{meaning[hazard][1]} Verify damage before committing funds.</p>
      <div className="rc-title"><strong>Road costs</strong>
        <select aria-label="Funding status" value={filter} onChange={e=>{view(e.target.value);more(6);}}>
          <option value="all">All</option><option value="funded">Funded</option><option value="pending">Unfunded</option>
        </select></div>
      {shown.slice(0,limit).map(r=><button key={r.i} className="rc-item" onClick={()=>open(r.i)}>
        <strong>{r.rank}. {r.name} <ArrowUpRight size={13}/></strong>
        <small>{r.roadClass} · {distance(r.km)} · {r.reason}</small>
        <span>{money(r.cost)} <b data-paid={r.funded}>{r.funded?'Funded':'Unfunded'}</b></span>
      </button>)}
      {!shown.length&&<p>No matching segments.</p>}
      {shown.length>limit&&<button onClick={()=>more(limit+20)}>Show more roads</button>}
      <button className="rc-export" onClick={download}><Download size={15}/> Export budget &amp; roads</button>
    </>}
  </section>;
}
