import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {verifyProvenanceIntegrity,type RoadObservationProvenanceRecord} from '../road_observation_provenance.js';

// Only operator-managed data. Built-in examples cannot be live observations.
export function accepted(record:RoadObservationProvenanceRecord,now=Date.now()){
  return !!record&&record.is_test_fixture===false&&typeof record.road_id==='string'&&!!record.road_id&&
    ['DIRECT_OBSERVED','OFFICIAL_REPORTED'].includes(record.ground_truth_type)&&
    Number.isFinite(record.latitude)&&Number.isFinite(record.longitude)&&
    Math.abs(record.latitude)<=90&&Math.abs(record.longitude)<=180&&
    Date.parse(record.observed_at)<=Date.parse(record.retrieved_at)&&Date.parse(record.retrieved_at)<=now&&
    Number.isInteger(record.pothole_count)&&record.pothole_count>=0&&
    (record.depth_status!=='MEASURED'||(Number.isFinite(record.depth_measured_mm)&&record.depth_measured_mm!>=0))&&
    typeof record.source_url==='string'&&/^https:\/\//i.test(record.source_url)&&
    verifyProvenanceIntegrity(record).valid;
}
export async function surveys(city:string){
  const dir=process.env['RESILIO_SURVEY_DIR'];
  if(!dir||!city||!/^[a-z0-9_-]+$/i.test(city))return {configured:false,records:[]};
  const rows:RoadObservationProvenanceRecord[]=JSON.parse(await readFile(join(dir,city+'.json'),'utf8'));
  return {configured:true,records:rows.filter(row=>accepted(row))
    .sort((a,b)=>Date.parse(b.observed_at)-Date.parse(a.observed_at))
    .map(r=>({id:r.road_id,at:r.observed_at,provider:r.source_provider,source:r.source_url,
      count:r.pothole_count,lat:r.latitude,lon:r.longitude,depth:r.depth_status==='MEASURED'?r.depth_measured_mm:null}))};
}
