type Point = [number, number];
type Side = { a: Point; b: Point; group: number; first: number };
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
const valid = (p: any): p is Point => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const cross = (x: number, y: number, u: number, v: number) => x*v-y*u;

// Index sides by latitude. A short street usually visits just one bucket.
// Each polygon has its own parity so overlapping parts form a union.
export function municipalMask(geometry: any) {
  const polygons: Point[][][] = geometry?.type === 'MultiPolygon' ? geometry.coordinates :
    geometry?.type === 'Polygon' ? [geometry.coordinates] : [];
  let west=Infinity, south=Infinity, east=-Infinity, north=-Infinity;
  for (const rings of polygons) for (const ring of rings) {
    if (ring.length < 3) throw new Error('Invalid municipal ring');
    for (const p of ring) {
      if (!valid(p)) throw new Error('Invalid boundary point');
      west=Math.min(west,p[0]); east=Math.max(east,p[0]);
      south=Math.min(south,p[1]); north=Math.max(north,p[1]);
    }
  }
  if (!(west<east && south<north)) throw new Error('Municipal polygon required');
  const rows = Array.from({length:2048}, (): Side[] => []);
  const row = (y:number) => Math.max(0,Math.min(rows.length-1, Math.floor((y-south)*rows.length/(north-south))));
  polygons.forEach((rings,group) => {
    for (const ring of rings) {
      let a=ring[ring.length-1]!;
      for (const b of ring) {
        if (!same(a,b)) {
          const first=row(Math.min(a[1],b[1])), last=row(Math.max(a[1],b[1]));
          const side={a,b,group,first};
          for (let j=first;j<=last;j++) rows[j]!.push(side);
        }
        a=b;
      }
    }
  });
  const parity = new Uint8Array(polygons.length);
  function contains(x:number,y:number) {
    if (x<west || x>east || y<south || y>north) return false;
    parity.fill(0);
    for (const {a,b,group} of rows[row(y)]!) {
      if (y<Math.min(a[1],b[1]) || y>Math.max(a[1],b[1]) || x>Math.max(a[0],b[0])) continue;
      const dx=b[0]-a[0], dy=b[1]-a[1];
      const d=cross(dx,dy,x-a[0],y-a[1]);
      if (Math.abs(d)<=1e-12*(Math.abs(dx)+Math.abs(dy)) && x>=Math.min(a[0],b[0])) return true;
      if ((a[1]>y)!==(b[1]>y) && (d>0)===(dy>0)) parity[group]=1-parity[group]!;
    }
    return parity.includes(1);
  }

  function clip(line:Point[]) {
    const parts:Point[][]=[];
    let active:Point[]|undefined, trimmed=false;
    for (let k=1;k<line.length;k++) {
      const p=line[k-1]!, q=line[k]!;
      if (same(p,q)) continue;
      const dx=q[0]-p[0], dy=q[1]-p[1];
      const left=Math.min(p[0],q[0]),right=Math.max(p[0],q[0]);
      const low=Math.min(p[1],q[1]),high=Math.max(p[1],q[1]);
      if (right<west || left>east || high<south || low>north) {
        trimmed=true; active=undefined; continue;
      }
      const cuts=[0,1], start=row(low), end=row(high);
      for (let j=start;j<=end;j++) for (const {a,b,first} of rows[j]!) {
        if (j>start && first<j) continue;
        if (Math.max(a[0],b[0])<left || Math.min(a[0],b[0])>right ||
            Math.max(a[1],b[1])<low || Math.min(a[1],b[1])>high) continue;
        const u=b[0]-a[0],v=b[1]-a[1], ax=a[0]-p[0],ay=a[1]-p[1];
        const det=cross(dx,dy,u,v);
        if (det!==0) {
          const t=cross(ax,ay,u,v)/det, s=cross(ax,ay,dx,dy)/det;
          if (s>=-1e-10 && s<=1+1e-10 && t>0 && t<1) cuts.push(t);
        } else if (Math.abs(cross(dx,dy,ax,ay))<=1e-12*(Math.abs(dx)+Math.abs(dy))) {
          for (const r of [a,b]) {
            const t=Math.abs(dx)>Math.abs(dy)?(r[0]-p[0])/dx:(r[1]-p[1])/dy;
            if (t>0 && t<1) cuts.push(t);
          }
        }
      }
      if (cuts.length>2) cuts.sort((a,b)=>a-b);
      const at=(t:number):Point=>t===0?p:t===1?q:[p[0]+dx*t,p[1]+dy*t];
      // Every interval between intersections is either fully inside or fully outside.
      let prev=0;
      for (let i=1;i<cuts.length;i++) {
        const t=cuts[i]!;
        if (t-prev<=1e-10 || (t<1 && 1-t<=1e-10)) continue;
        const mid=(prev+t)/2;
        if (contains(p[0]+dx*mid,p[1]+dy*mid)) {
          if (!active) { active=[at(prev)]; parts.push(active); }
          active.push(at(t));
        } else { active=undefined; trimmed=true; }
        prev=t;
      }
    }
    return {parts,trimmed};
  }
  return {contains,clip};
}

function metres(line:Point[]) {
  let length=0;
  for (let i=1;i<line.length;i++) {
    const a=line[i-1]!,b=line[i]!;
    length+=111195*Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1]);
  }
  return length;
}

export function municipalRoads(features:any[], geometry:any) {
  const mask=municipalMask(geometry), roads:any[]=[], ids=new Set<string>();
  let outside=0, invalid=0, clipped=0, recovered=0;
  for (const [i,f] of features.entries()) {
    const g=f?.geometry, props=f?.properties??{};
    const lines:Point[][]=g?.type==='LineString'?[g.coordinates]:g?.type==='MultiLineString' && Array.isArray(g.coordinates)?g.coordinates:[];
    let usable=false, cut=false;
    const pieces:Point[][]=[];
    for (const line of lines) {
      if (!Array.isArray(line) || line.length<2 || !line.every(valid)) continue;
      const points=line.map(([x,y]):Point=> x>=5 && x<=40 && y>=65 && y<=100?[y,x]:[x,y]);
      if (points.every(p=>same(p,points[0]!))) continue;
      usable=true;
      const {parts,trimmed}=mask.clip(points);
      cut ||= trimmed;
      pieces.push(...parts);
    }
    if (!usable) {invalid++;continue;}
    if (!pieces.length) {outside++;continue;}
    if (cut) clipped++;
    if (props.boundary_status==='OUTSIDE') recovered++;
    const source=String(props.id??f.id??('edge_'+i));
    pieces.forEach((coordinates,j)=>{
      let id=j?source+'::part'+(j+1):source;
      while (ids.has(id)) id+='::'+i;
      ids.add(id);
      const properties={...props,id,length_meters:metres(coordinates),boundary_status:cut?'CROSSING_BOUNDARY':'INSIDE'};
      if (cut || lines.length>1 || id!==source) {
        properties.source_road_id=source;
        if (properties.length!=null) properties.length=properties.length_meters;
        delete properties.source; delete properties.target;
      }
      roads.push({type:'Feature',geometry:{type:'LineString',coordinates},properties});
    });
  }
  const stats={source:features.length,outside,invalid,clipped,recovered,displayed:roads.length};
  return {type:'FeatureCollection',municipal:stats,features:roads};
}

