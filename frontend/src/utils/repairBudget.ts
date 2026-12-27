import {AUTHENTIC_TREATMENT_RATES as rates} from '../../../backend-ts/engine/models/treatment_rates.ts';
import type {Assessment} from '../../../backend-ts/engine/terrain_screen.ts';
import {formatExposure,priorities,lower,lengthOf,nameOf} from './roadStudy.ts';

export const units={
  SURFACE_TREATMENT:'Surface treatment',RESURFACING:'Resurfacing',RECONSTRUCTION:'Reconstruction',
  DRAINAGE_REPAIR:'Drainage',SHOULDER_REPAIR:'Shoulder',EMBANKMENT_REPAIR:'Embankment'
};
export type Settings={crore:string;work:keyof typeof units|'custom';rate:string};
export type PriorityMode='composite'|'risk'|'severity'|'traffic';
export const initialBudget:Settings={crore:'5',work:'SURFACE_TREATMENT',rate:''};
export const rateOf=(s:Settings)=>s.work==='custom'?Number(s.rate):rates[s.work].unit_cost*1000;
export const toCrore=(n:number)=>String(n/1e7);
export const urgency=['Elevated','High','Critical','Closed'];
export const rankingNote='Ranked by risk, damage severity, and traffic (closures first, then Critical/High/Elevated; within each band, composite score weights severity 40%, risk 35%, and traffic or road-class proxy 25%).';

const classTraffic:Record<string,number>={
  motorway:100,motorway_link:88,trunk:88,trunk_link:78,
  primary:76,primary_link:66,secondary:58,secondary_link:50,
  tertiary:42,tertiary_link:36,unclassified:28,residential:24,
  living_street:16,service:14,track:10
};

export function trafficOf(p:any){
  const u=p.simulation??p;
  const raw=u.aadt??u.traffic_volume??u.daily_traffic??p.aadt??p.traffic_volume??p.daily_traffic;
  if(Number.isFinite(raw)&&raw>0){
    const score=Math.min(100,Math.round(Math.log10(Math.max(10,Number(raw)))/Math.log10(100000)*100));
    const label=raw>=25000?'Heavy · '+Math.round(raw).toLocaleString('en-IN')+'/d':
      raw>=8000?'Moderate · '+Math.round(raw).toLocaleString('en-IN')+'/d':
      'Light · '+Math.round(raw).toLocaleString('en-IN')+'/d';
    return {trafficScore:score,trafficLabel:label,trafficSource:'Observed AADT' as const};
  }
  const cls=String(p.highway_class??p.highway??'').toLowerCase().trim();
  const base=classTraffic[cls]??28;
  const lanes=Number(p.lanes);
  const laneBoost=Number.isFinite(lanes)&&lanes>2?Math.min(14,(lanes-2)*5):0;
  const score=Math.min(100,base+laneBoost);
  const tier=score>=72?'Heavy':score>=45?'Moderate':'Light';
  return {trafficScore:score,trafficLabel:tier+' ('+(cls||'local')+' proxy)',trafficSource:'Class proxy' as const};
}

export function riskOf(p:any,a:Assessment|null,i:number){
  const u=p.simulation??p;
  const state=String(u.damage_state??u.damage_type??'').toUpperCase();
  const closed=!!(u.is_closed||u.is_blocked_by_debris||p.is_closed||p.is_blocked_by_debris||/CLOSED|IMPASSABLE|COLLAPSE/.test(state));
  const condition=Number.isFinite(u.rci)?u.rci:Number.isFinite(p.rci)?p.rci:null;
  const probability=u.failure_probability??p.failure_probability;
  const risk=Number.isFinite(probability)&&probability>=0&&probability<=1?probability:null;
  const loss=Number.isFinite(p.baseline?.rci)&&condition!=null?Math.max(0,p.baseline.rci-condition):0;
  const exposure=a?(a.value[i]/a.scenario.threshold-1)*(lower(a.scenario.hazard)?-1:1):0;
  const severe=/SEVERE|EXTENSIVE|DESTROY|CRITICAL|COMPLETE|HEAVY|MAJOR|PAVEMENT_HAZARD/.test(state)||u.pavement_hazard;
  const moderate=/MODERATE|PARTIAL|HIGH_THERMAL_RISK/.test(state);
  const band=closed?3:severe||loss>=30?2:moderate||loss>=15||exposure>=.5||(risk??0)>=.65||(condition??101)<=30?1:0;
  const basis=closed?'Closure / obstruction':severe?'Severe model damage':loss>=15?'RCI loss '+loss.toFixed(1):
    moderate?'Model impact':exposure>=.5?'High exposure':(risk??0)>=.65?'High model risk':(condition??101)<=30?'Low RCI':a?'Threshold reached':'Model impact';
  const traffic=trafficOf(p);
  const severityScore=Math.min(100,Math.round(
    closed?100:severe?85:Math.max(loss*2.4,condition!=null?Math.max(0,100-condition):0,moderate?52:24)
  ));
  const riskScore=Math.min(100,Math.round(
    closed?100:Math.max((risk??0)*100,Math.min(100,Math.max(0,exposure)*45+22))
  ));
  const priorityScore=Math.round(severityScore*0.4+riskScore*0.35+traffic.trafficScore*0.25);
  return {band,priority:urgency[band],basis,condition,risk,loss,exposure,severityScore,riskScore,priorityScore,...traffic};
}

export function budgetRows(roads:any[],a:Assessment|null,mode:PriorityMode='composite'){
  const ids=a?priorities(a):roads.flatMap(({properties:p},i)=>{
    const u=p.simulation;
    return u&&(u.is_affected||u.is_closed||u.is_blocked_by_debris||u.pavement_hazard||
      /^(SLIGHT|MINOR|MODERATE|SEVERE|EXTENSIVE|COMPLETE|COLLAPSE|DESTROYED|MAJOR|HEAVY|CRITICAL)$/i.test(u.damage_state??u.damage_type??'')||
      (Number.isFinite(u.rci)&&u.rci<p.baseline?.rci))?[i]:[];
  });
  const rows=ids.map(i=>{
    const p=roads[i].properties;
    return {i,rank:0,id:p.id,name:nameOf(p)||p.id,km:lengthOf(roads[i].geometry.coordinates)/1000,
      roadClass:p.highway_class||p.highway||'Unclassified',baselineRCI:(p.baseline??p).rci??null,
      ...riskOf(p,a,i),reason:a?formatExposure(a.value[i],a):p.is_closed?'Model closure':p.damage_type||p.damage_state||'Simulated impact'};
  });
  rows.sort((x,y)=>{
    if(y.band!==x.band)return y.band-x.band;
    if(mode==='traffic')return y.trafficScore-x.trafficScore||y.priorityScore-x.priorityScore||x.i-y.i;
    if(mode==='risk')return (y.risk??-1)-(x.risk??-1)||y.exposure-x.exposure||y.trafficScore-x.trafficScore||x.i-y.i;
    if(mode==='severity')return y.loss-x.loss||y.severityScore-x.severityScore||(x.condition??101)-(y.condition??101)||x.i-y.i;
    return y.loss-x.loss||y.priorityScore-x.priorityScore||y.exposure-x.exposure||(y.risk??-1)-(x.risk??-1)||
      y.trafficScore-x.trafficScore||(x.condition??101)-(y.condition??101)||x.i-y.i;
  });
  rows.forEach((r,i)=>{r.rank=i+1;});
  return rows;
}
export type Allocation=NonNullable<ReturnType<typeof allocate>>;
export function recommendation(plan:{km:number;segments:{km:number;cost:number}[]},target:number){
  const percent=Number.isFinite(target)?Math.min(100,Math.max(0,target)):0;
  const goal=plan.km*percent/100;
  let amount=0,km=0,count=0;
  if(percent>0)for(const segment of plan.segments){
    km+=segment.km;amount+=segment.cost;count++;
    if(percent<100&&km+1e-10>=goal)break;
  }
  return {percent,goal,km,count,amount,actual:plan.km?km/plan.km*100:0};
}
export function allocate(rows:ReturnType<typeof budgetRows>,settings:Settings){
  const rate=rateOf(settings),budget=Math.round(Number(settings.crore)*1e7);
  if(!settings.crore.trim()||!Number.isSafeInteger(budget)||budget<0||!(rate>0)||!Number.isFinite(rate))return null;
  let total=0,spent=0,km=0,covered=0,count=0;
  const segments=rows.map(row=>{
    const cost=Math.max(1,Math.round(row.km*rate));
    const funded=spent+cost<=budget;
    total+=cost;km+=row.km;
    if(funded){spent+=cost;covered+=row.km;count++;}
    return {...row,cost,funded};
  });
  if(!Number.isSafeInteger(total))return null;
  // Target lengths use whole segments, in descending priority order.
  const tiers=[25,50,100].map(p=>recommendation({km,segments},p).amount);
  return {budget,rate,segments,spent,remaining:budget-spent,total,gap:total-spent,km,covered,count,tiers};
}
