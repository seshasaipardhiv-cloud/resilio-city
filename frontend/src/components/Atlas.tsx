import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export function Arrow({reverse=false}:{reverse?:boolean}) {
  return reverse?<ArrowLeft aria-hidden="true" size={19}/>:<ArrowRight aria-hidden="true" size={19}/>;
}
export function Brand() {
  return <span className="brand"><svg viewBox="0 0 42 40" fill="none" stroke="currentColor" strokeWidth="4.5" aria-hidden="true">
    <path d="M3 36V17A14 14 0 0 1 17 3h9a12 12 0 0 1 0 24H16"/>
    <path d="M11 36V17a6 6 0 0 1 6-6h9a4 4 0 0 1 0 8H16m11 7 11 11m-20-9 9 10"/>
  </svg>Resilio City</span>;
}
export function Sheet({children,back,title,caption,wide=false,cityId}:{
  children:ReactNode;back:()=>void;title:string;caption:string;wide?:boolean;cityId?:string
}) {
  return <main className={'grove form-page'+(wide?' is-wide':'')+(cityId?' is-loading':'')}>
    <aside className="form-scene">
      {cityId ? <img className="loading-network" src={'/networks/'+encodeURIComponent(cityId)+'.svg'} alt="" onError={e=>{e.currentTarget.hidden=true}}/> : null}
      <Brand/>
      <div className="scene-caption">{cityId?'City network':'Resilio City'}<span> / </span>{caption}</div>
    </aside>
    <div className="form-scroll">
      <button className="scene-back" onClick={back}><Arrow reverse/> Back</button>
      <section className="form-body"><span className="kicker">{caption}</span><h1>{title}</h1>{children}</section>
    </div>
  </main>
}
