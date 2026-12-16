import type { Express } from 'express';
export type Aircraft={id:string;callsign:string;lat:number;lng:number;heading:number;altitude:number|null;speed:number|null;age:number};
export function cleanAircraft(rows:unknown):Aircraft[]{
 if(!Array.isArray(rows))return [];
 return rows.filter(p=>p&&typeof p.lat==='number'&&typeof p.lon==='number'&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&typeof p.seen_pos==='number'&&p.seen_pos<=120&&p.seen_pos>=0&&p.alt_baro!=='ground').slice(0,200).map(p=>({id:String(p.hex||'').slice(0,12),callsign:String(p.flight||p.hex||'항공기').trim().slice(0,20),lat:p.lat,lng:p.lon,heading:Number.isFinite(p.track)?p.track:0,altitude:typeof p.alt_baro==='number'?Math.round(p.alt_baro*.3048):null,speed:typeof p.gs==='number'?Math.round(p.gs*1.852):null,age:Math.round(p.seen_pos)}));
}
export function mountAircraft(app:Express){
 const cache=new Map<string,{at:number;aircraft:Aircraft[]}>(),inflight=new Map<string,Promise<{at:number;aircraft:Aircraft[]}>>();let budgetDay='',used=0,cooldown=0;
 app.get('/api/v2/aircraft',async(req,res)=>{
  const lat=Number(req.query.lat),lng=Number(req.query.lng),radius=Number(req.query.radius||100);
  if(req.query.lat===undefined||req.query.lng===undefined||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||![50,100,200].includes(radius)){res.status(400).json({error:'지도에서 조회할 지역을 선택해 주세요.'});return;}
  const center={lat:Math.round(lat*10)/10,lng:Math.round(lng*10)/10},key=`${center.lat}/${center.lng}/${radius}`,now=Date.now(),day=new Date(now).toISOString().slice(0,10);
  if(day!==budgetDay){budgetDay=day;used=0}
  const existing=cache.get(key);if(existing&&now-existing.at<60000){res.json({...existing,center,radius,cached:true,source:'adsb.lol'});return;}
  try{
   let request=inflight.get(key);
   if(!request){
    if(now<cooldown||used>=80){res.status(429).json({error:now<cooldown?'제공처가 잠시 쉬고 있어요. 조금 뒤 다시 조회해 주세요.':'오늘의 항공기 조회 횟수를 사용했어요. 내일 다시 조회해 주세요.'});return;}
    if(inflight.size>=2){res.status(429).json({error:'다른 지역을 조회 중이에요. 잠시 뒤 다시 눌러 주세요.'});return;}
    used++;
    request=(async()=>{const response=await fetch(`https://api.adsb.lol/v2/point/${center.lat}/${center.lng}/${Math.ceil(radius/1.852)}`,{signal:AbortSignal.timeout(12000)});if(response.status===429){cooldown=Date.now()+Math.max(60,Math.min(3600,Number(response.headers.get('retry-after'))||60))*1000;throw Error('제공처 조회 제한으로 잠시 후 다시 확인해 주세요.')}if(!response.ok)throw Error('항공기 위치 제공처에 연결하지 못했어요.');const value=await response.json();const item={at:Date.now(),aircraft:cleanAircraft(value.ac||value.aircraft)};cache.set(key,item);if(cache.size>24)cache.delete(cache.keys().next().value!);return item})().finally(()=>inflight.delete(key));inflight.set(key,request);
   }
   const value=await request;res.json({...value,center,radius,cached:false,source:'adsb.lol'});
  }catch(e){res.status(502).json({error:e instanceof Error?e.message:'항공기 위치를 가져오지 못했어요.'})}
 });
}
