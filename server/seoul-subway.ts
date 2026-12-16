import {readFileSync} from 'node:fs';
import {inBounds, type Bounds, type WorldResult, type WorldItem} from '../src/mobile/worldData.ts';

type Station = [code:string,name:string,line:string,lng:number,lat:number];
type Train = {
  statnNm?:string; subwayId?:string; trainNo?:string; recptnDt?:string; statnTnm?:string;
  trainSttus?:string; updnLine?:string; directAt?:string; lstcarAt?:string;
};
const source = JSON.parse(readFileSync(new URL('./data/capital-subway-stations.json', import.meta.url),'utf8')) as {
  sourceDate:string; sourceUrl:string; stations:Station[];
};
const liveSource = 'https://data.seoul.go.kr/dataList/OA-12601/A/1/datasetView.do';
const licenseUrl = 'https://www.kogl.or.kr/info/licenseType1.do';
const aliases: Record<string,string> = {
  경부선:'1호선', 경원선:'1호선', 경인선:'1호선', 장항선:'1호선',
  일산선:'3호선', 과천선:'4호선', 안산선:'4호선', 진접선:'4호선',
  별내선:'8호선', '9호선(연장)':'9호선', '7호선(인천)':'7호선',
  중앙선:'경의중앙선', 수인선:'수인분당선', 분당선:'수인분당선',
  '신분당선(연장)':'신분당선', '신분당선(연장2)':'신분당선', 공항철도1호선:'공항철도',
};
const liveLines = new Set(['1호선','2호선','3호선','4호선','5호선','6호선','7호선','8호선','9호선','경의중앙선','공항철도','경춘선','수인분당선','신분당선','우이신설선']);
const byLine = new Map<string,Station[]>();
for (const station of source.stations) {
  const line = aliases[station[2]] ?? station[2];
  const items=byLine.get(line);
  if(items)items.push(station);
  else byLine.set(line,[station]);
}
export const capitalSubwayLines = [...byLine.keys()].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}))
  .map(name=>({name,live:liveLines.has(name)}));

export function stationsForLine(line:string,bounds:Bounds):WorldResult {
  const lines = line ? [line] : [...byLine.keys()];
  const items = lines.flatMap(current => (byLine.get(current) ?? []).filter(station=>inBounds(station[3],station[4],bounds)).map(([code,name,branch,lng,lat])=>({
    id:`subway-station-${branch}-${code}`,name,lng,lat,kind:'station',at:source.sourceDate+'T00:00:00+09:00',
    detail:branch===current?`${current} · 지하철역 위치`:`${current} · ${branch} 구간 역 위치`,
  })));
  return {items, at:new Date().toISOString(),source:'서울특별시 · 지하철역 좌표정보',sourceUrl:source.sourceUrl,sourceDate:source.sourceDate,
    license:'공공누리 제1유형',licenseUrl,message:`${line || '수도권 지하철'} 역 위치 · 지도에서 역을 선택해 보세요.`};
}

function stationKey(name:string) {
  return name.replace(/\(.*?\)/g,'').replace(/\s+/g,'').replace(/^서울역$/,'서울');
}
const states:Record<string,string>={'0':'진입','1':'도착','2':'출발','3':'전역 출발'};
export function trainItems(line:string, data:Train[], now=Date.now()):WorldItem[] {
  const candidates = new Map<string,Station|null>();
  for (const station of byLine.get(line)??[]) {
    const key=stationKey(station[1]);
    const previous=candidates.get(key);
    if(previous === undefined) candidates.set(key,station);
    else if(previous && (Math.abs(previous[3]-station[3])>.002 || Math.abs(previous[4]-station[4])>.002)) candidates.set(key,null);
  }
  const result=new Map<string,WorldItem>();
  for(const train of data){
    if(!train.statnNm||!/^\d{1,12}$/.test(train.trainNo||'')||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(train.recptnDt||''))continue;
    const station=candidates.get(stationKey(train.statnNm));
    const timestamp=Date.parse(train.recptnDt!.replace(' ','T')+'+09:00');
    if(!station||!Number.isFinite(timestamp)||timestamp<now-5*60000||timestamp>now+30000)continue;
    const [,, ,lng,lat]=station;
    const id=`${line}-${train.trainNo}`;
    if(result.has(id)&&Date.parse(result.get(id)!.at)>=timestamp)continue;
    const destination=train.statnTnm?`${train.statnTnm}행`:'';
    const service=({'1':'급행','7':'특급'} as Record<string,string>)[train.directAt??''];
    result.set(id,{id,name:`${line} ${train.trainNo} · ${station[1]}`,lng,lat,kind:'train',at:new Date(timestamp).toISOString(),
      detail:[destination,states[train.trainSttus??''],service,train.lstcarAt==='1'?'막차':'','서울시가 보고한 기준 역 위치'].filter(Boolean).join(' · ')});
  }
  return [...result.values()];
}

const pending=new Map<string,Promise<WorldItem[]>>(), cache=new Map<string,{until:number;items:WorldItem[]}>();
let quotaDay='', calls=0;
export function seoulSubwayConfigured() {
  const key=process.env.SEOUL_SUBWAY_API_KEY?.trim();
  return !!key && key!=='sample';
}
async function recentTrains(line:string) {
  const hit=cache.get(line);
  const now=Date.now();
  if(hit && hit.until>now)return hit.items;
  const running=pending.get(line);
  if(running)return running;
  const day=new Date(now+9*3600000).toISOString().slice(0,10);
  if(day!==quotaDay){quotaDay=day;calls=0;}
  if(calls>=950||pending.size>=3)throw Error('서울시 열차 조회량 제한');
  calls++;
  const key=process.env.SEOUL_SUBWAY_API_KEY!.trim();
  const task=(async()=>{
    const result=await fetch(`https://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}/json/realtimePosition/0/300/${encodeURIComponent(line)}`,
      {signal:AbortSignal.timeout(6500),redirect:'error'});
    if(!result.ok)throw Error('서울시 실시간 열차 서버 응답 오류');
    const data=await result.json();
    const code=data.errorMessage?.code??data.code;
    if(code!=='INFO-000'&&code!=='INFO-200')throw Error('서울시 열차 조회 실패');
    const items=trainItems(line,Array.isArray(data.realtimePositionList)?data.realtimePositionList:[]);
    cache.set(line,{items,until:Date.now()+90000});
    return items;
  })().finally(()=>pending.delete(line));
  pending.set(line,task);
  return task;
}
export async function subwayFor(line:string,bounds:Bounds,live:boolean):Promise<WorldResult> {
  const stations=stationsForLine(line,bounds);
  if(!live)return stations;
  if(!liveLines.has(line)||!seoulSubwayConfigured()){
    return {...stations,message:'열차 위치는 연결 준비 중이에요. 현재 지도에는 역 위치를 표시해요.'};
  }
  try{
    const rows=await recentTrains(line);
    const items=rows.filter(train=>Date.now()-Date.parse(train.at)<=5*60000&&inBounds(train.lng,train.lat,bounds));
    return {...stations,items,source:'서울특별시 TOPIS · 실시간 열차 위치정보',sourceUrl:liveSource,
      message:items.length?'최근 5분 이내 보고 · 열차 GPS 대신 기준 역 좌표에 표시해요.':'이 지도 범위에서 최근 보고된 열차가 없어요.'};
  }catch{
    return {...stations,message:'서울시 열차 정보에 연결하지 못했어요. 현재 지도에는 역 위치를 표시해요.',partial:true};
  }
}
