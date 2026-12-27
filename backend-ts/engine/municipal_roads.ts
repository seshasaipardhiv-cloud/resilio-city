import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

import { municipalRoads } from './municipal_geometry.ts';

// Leave the repository data untouched. Publish complete gzip files by atomic rename.
export function prepareMunicipal(raw:string) {
  const root=path.dirname(path.dirname(raw)), id=path.basename(raw,'.geojson.gz');
  const boundary=path.join(root,'municipal_polygons_cache',id+'.json');
  if (!fs.existsSync(raw) || /^(synthetic_|hypothetical_)/.test(id)) return null;
  const dir=path.join(root,'.cache','municipal');
  const dest=path.join(dir,path.basename(raw)), info=dest+'.json';
  const key=['v2',...[raw,boundary].map(file=>{const s=fs.statSync(file);return s.size+'-'+s.mtimeMs;})].join('/');
  if (fs.existsSync(info) && fs.existsSync(dest)) {
    const cached=JSON.parse(fs.readFileSync(info,'utf8'));
    if (cached.key===key && fs.statSync(dest).size===cached.size) return cached;
  }
  const data=JSON.parse(gunzipSync(fs.readFileSync(raw)).toString());
  const result=municipalRoads(data.features,JSON.parse(fs.readFileSync(boundary,'utf8')));
  const bytes=gzipSync(JSON.stringify(result),{level:3});
  const meta={key,...result.municipal,size:bytes.length,hash:createHash('sha256').update(bytes).digest('hex')};
  fs.mkdirSync(dir,{recursive:true});
  for (const [file,content] of [[dest,bytes],[info,JSON.stringify(meta)]] as const) {
    const tmp=file+'.'+process.pid+'.tmp';
    fs.writeFileSync(tmp,content);
    fs.renameSync(tmp,file);
  }
  return meta;
}
