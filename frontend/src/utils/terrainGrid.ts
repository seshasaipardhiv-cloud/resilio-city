import {pixel} from '../../../backend-ts/engine/terrain_screen.ts';
type Bounds=[number,number,number,number];
export async function fetchGrid([west,south,east,north]:Bounds,
  readTile:(url:string)=>Promise<Uint8ClampedArray|Uint8Array>,
  progress:(done:number,total:number)=>void=()=>{}){
  if(!(west<east&&south<north&&south>-80&&north<80&&west>=-180&&east<=180))throw Error('A valid municipal extent is required.');
  let zoom=12;
  const layout=()=>{
    const [x,y]=pixel(west,north,zoom),[right,bottom]=pixel(east,south,zoom);
    const left=Math.floor(x)-48,top=Math.floor(y)-48;
    return {left,top,width:Math.ceil(right)-left+48,height:Math.ceil(bottom)-top+48};
  };
  while(zoom>8&&layout().width*layout().height>1200000)zoom--;
  const {width,height,left,top}=layout();
  if(width*height>1500000)throw Error('This extent is too large for a municipal terrain grid.');
  const z=new Float32Array(width*height).fill(NaN);
  const todo:Array<[number,number]>=[];
  for(let x=Math.floor(left/256);x<=Math.floor((left+width-1)/256);x++)
    for(let y=Math.floor(top/256);y<=Math.floor((top+height-1)/256);y++)todo.push([x,y]);
  const total=todo.length;
  let done=0;
  async function next(){
    while(todo.length){
      const [x,y]=todo.pop()!;
      const url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+zoom+'/'+x+'/'+y+'.png';
      let rgba:Uint8ClampedArray|Uint8Array|undefined;
      for(let retry=0;retry<2&&!rgba;retry++){
        try{
          const bytes=await readTile(url);
          if(bytes.length!==256*256*4)throw Error('Unexpected elevation tile.');
          rgba=bytes;
        }catch(cause){if(retry)throw Error('Terrain tile unavailable. Reconnect and retry. No elevations were invented.',{cause});}
      }
      if(!rgba)throw Error('Missing terrain tile');
      for(let row=0;row<256;row++){
        const yy=y*256+row-top;
        if(yy<0||yy>=height)continue;
        for(let col=0;col<256;col++){
          const xx=x*256+col-left;
          if(xx<0||xx>=width)continue;
          const j=(row*256+col)*4;
          const h=rgba[j]*256+rgba[j+1]+rgba[j+2]/256-32768;
          if(rgba[j+3]===255&&h>=-500&&h<9000)z[yy*width+xx]=h;
        }
      }
      progress(++done,total);
    }
  }
  await Promise.all(Array.from({length:4},next));
  if(z.some(h=>!Number.isFinite(h)))throw Error('Elevation grid contains missing cells. Scenario paused.');
  const cell=40075016.686*Math.cos((south+north)*Math.PI/360)/(256*2**zoom);
  return {width,height,cell,z,zoom,west:left,north:top};
}
