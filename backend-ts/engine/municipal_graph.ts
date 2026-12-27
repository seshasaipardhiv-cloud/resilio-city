import {municipalRoads} from './municipal_geometry.js';

// Clip before building either view. Never connect across a hole or across
// disjoint municipalities. Preserve upstream junction IDs at genuine endpoints.
export function municipalGraph(edges:any[],nodes:Record<string,any>,polygon:any) {
  const sourceLines=edges.map((edge,index)=>{
    const a=nodes[edge.source], b=nodes[edge.target];
    const geometry=edge.geometry?.type?edge.geometry:{type:'LineString',coordinates:Array.isArray(edge.geometry)?edge.geometry:edge.polyline?.length>=2
      ?edge.polyline:a&&b?[[a.lon,a.lat],[b.lon,b.lat]]:[]};
    return {geometry,properties:{id:edge.id??'edge_'+index,index}};
  });
  const clipped=municipalRoads(sourceLines,polygon);
  if(clipped.municipal.invalid)throw new Error('Missing or unusable geometry in '+clipped.municipal.invalid+' road records. Repair the source before publishing.');
  if(!clipped.features.length)throw new Error('No usable streets inside this boundary.');
  const graph:Record<string,any>=Object.create(null);
  const segments=clipped.features.map(f=>{
    const p=f.properties,edge=edges[p.index],line=f.geometry.coordinates;
    function junction(pt:number[],key:string,side:string){
      const old=nodes[key];
      if(old && old.lon===pt[0] && old.lat===pt[1]){
        graph[key]=old;
        return key;
      }
      const original=sourceLines[p.index]!.geometry.coordinates;
      const end=side==='a'?original[0]:original.at(-1);
      const unchanged=end?.[0]===pt[0] && end?.[1]===pt[1];
      const id=unchanged&&!old ? key ?? 'xy:'+pt.join(',')+':'+(edge.layer??(edge.is_bridge?1:edge.is_tunnel?-1:0)) : 'cut:'+p.id+':'+side;
      graph[id]={id,lon:pt[0],lat:pt[1],type:'intersection'};
      return id;
    }
    const source=junction(line[0],edge.source,'a'),target=junction(line.at(-1),edge.target,'b');
    const speed=edge.speed_limit_kmh||edge.maxspeed;
    return {...edge,id:p.id,source,target,polyline:line,length_meters:p.length_meters,length:p.length_meters,
      ...(speed>0?{travel_time_seconds:p.length_meters*3.6/speed}:{}),
      ...(edge.geometry?{geometry:f.geometry}:{}),
      boundary_status:p.boundary_status};
  });
  return {nodes:graph,edges:segments,stats:clipped.municipal};
}
