import {AUTHENTIC_TREATMENT_RATES as rates} from '../../../backend-ts/engine/models/treatment_rates.ts';
import type {Assessment} from '../../../backend-ts/engine/terrain_screen.ts';
import {formatExposure,priorities,lengthOf,nameOf} from './roadStudy.ts';

export const units={
  SURFACE_TREATMENT:'Surface treatment',RESURFACING:'Resurfacing',RECONSTRUCTION:'Reconstruction',
  DRAINAGE_REPAIR:'Drainage',SHOULDER_REPAIR:'Shoulder',EMBANKMENT_REPAIR:'Embankment'
};
export type Settings={crore:string;work:keyof typeof units|'custom';rate:string};
export const initialBudget:Settings={crore:'5',work:'SURFACE_TREATMENT',rate:''};
export const rateOf=(s:Settings)=>s.work==='custom'?Number(s.rate):rates[s.work].unit_cost*1000;
export const toCrore=(n:number)=>String(n/1e7);
export function budgetRows(roads:any[],a:Assessment|null){
  const ids=a?priorities(a):roads.flatMap(({properties:p},i)=>{
    const u=p.simulation;
    return u&&(u.is_affected||u.is_closed||u.is_blocked_by_debris||
      (Number.isFinite(u.rci)&&u.rci<p.baseline?.rci))?[i]:[];
  }).sort((i,j)=>(roads[j].properties.failure_probability??0)-(roads[i].properties.failure_probability??0));
  return ids.map((i,rank)=>{
    const p=roads[i].properties;
    return {i,rank:rank+1,id:p.id,name:nameOf(p)||p.id,km:lengthOf(roads[i].geometry.coordinates)/1000,
      roadClass:p.highway_class||p.highway||'Unclassified',baselineRCI:(p.baseline??p).rci??null,
      reason:a?formatExposure(a.value[i],a):p.is_closed?'Model closure':p.damage_type||'Simulated impact'};
  });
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
  const tiers=[.25,.5,1].map(share=>{
    let sum=0,d=0;
    for(const r of segments){sum+=r.cost;d+=r.km;if(share<1&&d>=km*share)break;}
    return sum;
  });
  return {budget,rate,segments,spent,remaining:budget-spent,total,gap:total-spent,km,covered,count,tiers};
}
