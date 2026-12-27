import {recommendation,rankingNote,urgency,type Allocation} from './repairBudget.ts';
import {meaning} from './roadStudy.ts';

export const volumeSize=240;
export type ReportInput={
  city:string;hazard:string;scenario:string;generated:string;work:string;target:number;
  plan:Allocation;part:number;priorityModeLabel?:string;
};
const money=(n:number)=>'INR '+n.toLocaleString('en-IN',{maximumFractionDigits:2});
const crore=(n:number)=>'(₹'+(n/1e7).toFixed(2)+' Cr)';
const metres=(km:number)=>km>=1?km.toFixed(2)+' km':Math.round(1000*km).toLocaleString('en-IN')+' m';
const pct=(n:number)=>n.toFixed(1)+'%';

// Executive Obsidian + Warm Stone + Burnt Orange palette (matches host UI)
const ink='#171412';
const accent='#dc6b38';
const accentSoft='#fbf0ea';
const stone='#f6f2ed';
const border='#e1d8ce';
const muted='#635951';
const danger='#a83226';
const ok='#2f6b4e';

const pad=(n:number)=>String(n).padStart(2,'0');
const heading=(text:string)=>({text,fontSize:13,bold:true,color:ink,margin:[0,16,0,6]});
const cells=(values:string[],aligns?:string[])=>values.map((text,i)=>({
  text,bold:true,fontSize:8.5,color:'#faf7f2',fillColor:ink,
  alignment:aligns?.[i]??(i?'right':'left'),margin:[0,2,0,2]
}));
const row=(values:string[],highlight=false,aligns?:string[])=>values.map((text,i)=>({
  text,bold:highlight,color:highlight?accent:ink,
  fillColor:highlight?accentSoft:undefined,
  alignment:aligns?.[i]??(i?'right':'left')
}));
const lines={
  hLineWidth:()=>.5,vLineWidth:()=>0,hLineColor:()=>border,
  paddingTop:()=>5.5,paddingBottom:()=>5.5,paddingLeft:()=>7,paddingRight:()=>7
};

export function reportDefinition({plan:p,city,hazard,scenario,generated,target,work,part,priorityModeLabel}:ReportInput){
  const rec=recommendation(p,target);
  const full=recommendation(p,100);
  const totalParts=Math.ceil(p.segments.length/volumeSize);
  const from=part*volumeSize,to=Math.min(from+volumeSize,p.segments.length);
  const portions=p.segments.slice(from,to);
  if(!portions.length)throw Error('No segments in the selected report volume.');
  const levels=[...new Set([target,25,50,75,100])].sort((a,b)=>a-b);
  const bands=urgency.map(()=>({count:0,km:0,amount:0,paid:0}));
  for(const r of p.segments){
    const g=bands[r.band];g.count++;g.km+=r.km;g.amount+=r.cost;if(r.funded)g.paid+=r.cost;
  }
  const textLength=(text:string)=>Array.from(text).slice(0,72).join('');
  const allocPct=p.total?Math.min(100,Math.round(p.spent/p.total*100)):0;

  return {
    pageSize:'A4',pageMargins:[38,56,38,48],
    info:{title:city+' | '+hazard+' Road Repair Budget Plan',author:'Resilio City'},
    defaultStyle:{font:'Roboto',fontSize:9.2,color:ink,lineHeight:1.18},
    header:()=>({margin:[38,22,38,0],stack:[
      {columns:[
        {text:'RESILIO CITY   /   ROAD RECOVERY PLAN',color:accent,bold:true,fontSize:8.5,characterSpacing:1.1},
        {text:generated,alignment:'right',color:muted,fontSize:8.5}
      ]},
      {canvas:[{type:'line',x1:0,y1:5,x2:519,y2:5,lineWidth:0.6,lineColor:border}]}
    ]}),
    footer:(page:number,total:number)=>({margin:[38,12,38,0],fontSize:8,color:muted,stack:[
      {canvas:[{type:'line',x1:0,y1:0,x2:519,y2:0,lineWidth:0.5,lineColor:border}]},
      {margin:[0,5,0,0],columns:[
        {text:'Planning estimate · '+city+' · '+hazard+(totalParts>1?' · Part '+(part+1)+' of '+totalParts:''),width:'*'},
        {text:'Page '+pad(page)+' of '+pad(total),alignment:'right',width:80}
      ]}
    ]}),
    content:[
      // Title Banner
      {text:city.toUpperCase()+'  ·  '+hazard.toUpperCase(),fontSize:10,color:accent,bold:true,characterSpacing:1},
      {text:'Road Repair Budget Plan',fontSize:25,bold:true,color:ink,margin:[0,2,0,4]},
      {text:work+'  ·  '+money(p.rate)+' / km  ·  '+scenario,fontSize:9,color:muted,margin:[0,0,0,12]},

      // Side-by-side KPI Hero Cards: Target % vs 100% Repair Everything
      {table:{widths:['*','*'],body:[[
        {fillColor:ink,margin:[12,10,12,10],stack:[
          {text:'RECOMMENDED FOR '+target+'% COVERAGE',fontSize:8,color:'#f2b494',bold:true,characterSpacing:.8},
          {text:money(rec.amount),color:'#ffffff',fontSize:20,bold:true,margin:[0,4,0,1]},
          {text:crore(rec.amount)+'  ·  '+rec.count.toLocaleString('en-IN')+' segments  ·  '+metres(rec.km)+' ('+pct(rec.actual)+')',color:'#ddd4cb',fontSize:8.2}
        ]},
        {fillColor:stone,margin:[12,10,12,10],stack:[
          {text:'REPAIR EVERYTHING (100% TARGET)',fontSize:8,color:accent,bold:true,characterSpacing:.8},
          {text:money(full.amount),color:ink,fontSize:20,bold:true,margin:[0,4,0,1]},
          {text:crore(full.amount)+'  ·  '+full.count.toLocaleString('en-IN')+' segments  ·  '+metres(full.km)+' (100.0%)',color:muted,fontSize:8.2}
        ]}
      ]]},layout:{hLineWidth:()=>0,vLineWidth:()=>6,vLineColor:()=>'#ffffff'}},

      // Allocation Summary + Visual Bar
      heading('Budget Allocation Summary'),
      {table:{widths:['*','*','*'],body:[
        cells(['Available Budget','Allocated','Remaining Unspent'],['left','right','right']),
        row([money(p.budget),money(p.spent),money(p.remaining)],false,['left','right','right']),
        cells(['Total Repair Cost (100%)','Unfunded Gap','Funded Length'],['left','right','right']),
        row([money(p.total),money(p.gap),metres(p.covered)+' / '+metres(p.km)+' ('+allocPct+'%)'],false,['left','right','right'])
      ]},layout:lines},
      {margin:[0,6,0,2],canvas:[
        {type:'rect',x:0,y:0,w:519,h:6,r:3,color:'#e9e1d8'},
        {type:'rect',x:0,y:0,w:Math.max(0,519*allocPct/100),h:6,r:3,color:accent}
      ]},

      // Coverage Options Table (25%, 50%, 75%, 100% + selected target)
      heading('Recommended Budget by Repair Percentage'),
      {table:{widths:[78,60,82,58,'*'],body:[
        cells(['Target','Segments','Length','Actual','Recommended Budget'],['left','right','right','right','right']),
        ...levels.map(level=>{
          const t=recommendation(p,level);
          const label=level===100?'100% (All)':level+'%'+(level===target?' (Selected)':'');
          return row([label,t.count.toLocaleString('en-IN'),metres(t.km),pct(t.actual),money(t.amount)],level===target,['left','right','right','right','right']);
        })
      ]},layout:lines},

      // Priority Breakdown
      heading('Priority Band Breakdown'),
      {table:{widths:['*',58,76,105,105],body:[
        cells(['Priority Band','Segments','Length','Estimated Cost','Allocated Spend'],['left','right','right','right','right']),
        ...bands.map((g,k)=>row([urgency[k],g.count.toLocaleString('en-IN'),metres(g.km),money(g.amount),money(g.paid)],false,['left','right','right','right','right'])).reverse()
      ]},layout:lines},

      // Prioritization Method Box
      {margin:[0,12,0,0],table:{widths:['*'],body:[[{fillColor:stone,margin:[10,8,10,8],stack:[
        {text:'PRIORITIZATION METHOD: '+(priorityModeLabel||'Risk + Damage Severity + Traffic').toUpperCase(),fontSize:8,bold:true,color:accent,characterSpacing:.6},
        {text:rankingNote+' Coverage targets fund whole segments in rank order; segments exceeding remaining budget are skipped. Field verification is required before committing public funds.',fontSize:8.2,color:muted,margin:[0,3,0,0]}
      ]}]]},layout:'noBorders'},

      // Page 2+: Detailed Road Priorities Schedule
      {text:'Prioritized Road Schedule',pageBreak:'before',fontSize:20,bold:true,color:ink,margin:[0,0,0,4]},
      {text:'Ranks '+(from+1)+'–'+to+' of '+p.segments.length+'  ·  '+p.count+' funded across entire plan  ·  Sorted by '+(priorityModeLabel||'Risk + Damage Severity + Traffic'),bold:true,fontSize:9,color:accent},
      {text:meaning[hazard][1]+' RCI is a snapshot estimate; dash (—) means unrecorded. Traffic shows observed AADT when available, or road-class proxy otherwise.',margin:[0,4,0,10],fontSize:8.2,color:muted},

      {fontSize:8,table:{headerRows:1,dontBreakRows:true,widths:[28,128,84,78,34,50,'*'],body:[
        cells(['#','Road / Segment','Risk / Severity','Traffic','Score','Length','Cost / Status'],['left','left','left','left','right','right','right']),
        ...portions.map((r:any)=>[
          {text:String(r.rank),bold:true,color:ink},
          {stack:[
            {text:textLength(String(r.name)),bold:true,color:ink},
            {text:String(r.id),fontSize:7,color:muted},
            {text:'RCI '+(Number.isFinite(r.baselineRCI)?Number(r.baselineRCI).toFixed(1):'—'),fontSize:7.2,color:muted}
          ]},
          {stack:[
            {text:r.priority,bold:true,color:r.band>=2?danger:accent},
            {text:r.basis,fontSize:7.5},
            {text:String(r.reason),fontSize:7,color:muted}
          ]},
          {stack:[
            {text:r.trafficLabel||'—',fontSize:7.5,bold:true},
            {text:r.trafficSource||'Class proxy',fontSize:6.8,color:muted}
          ]},
          {text:Number.isFinite(r.priorityScore)?String(r.priorityScore):'—',bold:true,alignment:'right'},
          {text:metres(r.km),alignment:'right'},
          {stack:[
            {text:money(r.cost),bold:true},
            {text:r.funded?'FUNDED':'UNFUNDED',fontSize:7,bold:true,color:r.funded?ok:accent}
          ],alignment:'right'}
        ])
      ]},layout:{...lines,fillColor:(n:number)=>n&&n%2===0?stone:null}}
    ]
  };
}
