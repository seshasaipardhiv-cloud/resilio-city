// A short lane marking travels around the click. Keep it outside React so
// map interactions never rebuild large geometry buffers just for feedback.
export function installClickMotion() {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const flashes=new Set<HTMLElement>();
  const presses=new WeakMap<HTMLElement,Animation>();
  let down:{x:number;y:number}|null=null;
  const pointer=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};};
  const clear=()=>{for(const el of flashes)el.remove();flashes.clear();};
  function click(event:MouseEvent){
    if(reduced.matches || !(event.target instanceof Element) || event.button!==0)return;
    if(event.detail && down && Math.hypot(event.clientX-down.x,event.clientY-down.y)>8)return;
    if(event.target.closest('input:not([type=checkbox],[type=radio],[type=submit]),textarea,[contenteditable=true]'))return;
    const control=event.target.closest<HTMLElement>('button,a[href],summary,[role=tab],[role=button],[role=option],label');
    if(control?.matches(':disabled,[aria-disabled=true]'))return;
    let x=event.clientX,y=event.clientY;
    if(!event.detail){
      if(!control)return;
      const box=control.getBoundingClientRect();
      x=box.x+box.width/2;y=box.y+box.height/2;
    }
    if(control && control.animate){
      presses.get(control)?.cancel();
      presses.set(control,control.animate([{scale:1},{scale:.96,offset:.21},{scale:1.015,offset:.66},{scale:1}],
        {duration:315,easing:'cubic-bezier(.22,.72,.21,1)'}));
    }
    if(flashes.size>=6){const first=flashes.values().next().value;if(first){first.remove();flashes.delete(first);}}
    const pulse=document.createElement('span');
    pulse.className=event.target.closest('canvas')?'lane-pulse on-map':'lane-pulse';
    pulse.setAttribute('aria-hidden','true');
    pulse.style.left=x+'px';pulse.style.top=y+'px';
    const remove=()=>{pulse.remove();flashes.delete(pulse);};
    flashes.add(pulse);
    document.body.append(pulse);
    window.setTimeout(remove,680);
  }
  document.addEventListener('pointerdown',pointer,true);
  document.addEventListener('click',click,true);
  reduced.addEventListener('change',clear);
  return ()=>{
    document.removeEventListener('pointerdown',pointer,true);
    document.removeEventListener('click',click,true);
    reduced.removeEventListener('change',clear);
    clear();
  };
}
