import {assess,type Field,type PackedRoads,type Scenario} from '../../../backend-ts/engine/terrain_screen.ts';

import {fetchGrid} from './terrainGrid.ts';

type Bounds=[number,number,number,number];
async function tile(url:string){
  const res=await fetch(url,{signal:AbortSignal.timeout(14000),cache:'force-cache'});
  if(!res.ok)throw Error('DEM tile missing');
  const image=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'});
  try{
    if(image.width!==256||image.height!==256)throw Error('Unexpected elevation tile.');
    const ctx=new OffscreenCanvas(256,256).getContext('2d',{willReadFrequently:true})!;
    ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,256,256).data;
  }finally{image.close();}
}
let grid:Field|undefined;
self.onmessage=async({data}:{data:{run?:number;bounds?:Bounds;scenario?:Scenario;roads?:PackedRoads}})=>{
  try{
    if(data.bounds){
      grid=await fetchGrid(data.bounds,tile,(done,total)=>self.postMessage({type:'progress',done,total}));
      let low=Infinity,high=-Infinity;
      for(const el of grid.z){low=Math.min(low,el);high=Math.max(high,el);}
      self.postMessage({type:'ready',grid,cell:grid.cell,zoom:grid.zoom,low,high});
    }else if(data.scenario&&data.roads&&grid){
      const result=assess(grid,data.roads,data.scenario,true);
      self.postMessage({type:'result',result,run:data.run});
    }
  }catch(e){self.postMessage({type:'error',message:e instanceof Error?e.message:'Terrain processing failed.'});}
};
