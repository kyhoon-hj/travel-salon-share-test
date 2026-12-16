import {createReadStream,createWriteStream} from 'node:fs';
import {access,mkdir,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync,type SQLOutputValue} from 'node:sqlite';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createGunzip} from 'node:zlib';
import type {StoryPlace} from '../src/mobile/travelPlaces.ts';
import type {MapBounds,TourismScope} from '../src/mobile/tourismTypes.ts';
import {placeQueryTerms} from '../src/mobile/placeThemes.ts';
import {getCafeVisitInfo,seongsuCafeVisitInfo} from './seongsu-cafe-visit-info.ts';

const dataset='dining-20260930.sqlite';
const sources=['00','01'].map(part=>new URL(`./data/${dataset}.gz.${part}`,import.meta.url));
const sourceUrl='https://www.data.go.kr/data/15083033/fileData.do';
const fields='id,kind,name,category,province,district,neighborhood,address,lat,lng';
const prefix='dining-';
const foodWords=new Set(['맛집','식당','음식점','밥집','restaurants','restaurant']);
const cafeWords=new Set(['카페','찻집','cafes','cafe','café']);

function mapRow(row:Record<string,SQLOutputValue>):StoryPlace {
  const {id,name,category,province,district,neighborhood,address,lat,lng,kind}=row;
  const cafe=kind===2;
  const cafeVisitInfo=cafe?getCafeVisitInfo(String(id),String(name),String(address)):undefined;
  return {id:prefix+id,name:String(name),category:String(category),country:'대한민국',province:String(province),
    cityName:String(district),cityId:String(district),district:String(district),neighborhood:String(neighborhood),
    address:String(address),lat:Number(lat),lng:Number(lng),isFeatured:0,catalog:true,diningKind:cafe?'cafe':'food',
    catalogCategory:cafe?'카페·찻집':'음식점',specialtyMaterial:String(category),
    description:`공공 상권정보에 '${category}' 업종으로 등록된 장소예요. 운영 시간과 휴무는 방문 전에 확인해 주세요.`,
    sourceName:'소상공인시장진흥공단 상가(상권)정보',sourceUrl,sourceDate:'2026-09-30',...(cafeVisitInfo?{cafeVisitInfo}:{})};
}

function diningFilter(scope:TourismScope,region?:string,excludedIds:string[] = []) {
  if(scope.facility&&scope.facility!=='exclude'||scope.area==='overseas'||scope.country&&scope.country!=='대한민국')return;
  if(scope.theme&&scope.theme!=='food'&&scope.theme!=='cafe')return;
  if(!['전체','음식점','카페·찻집'].includes(scope.category))return;
  const tokens=placeQueryTerms(scope.query);
  const kind=scope.theme==='cafe'||scope.category==='카페·찻집'?2:scope.theme==='food'||scope.category==='음식점'?1:
    tokens.some(token=>cafeWords.has(token))?2:tokens.some(token=>foodWords.has(token))?1:0;
  if(!kind&&!tokens.length)return;
  const clauses:string[]=[],parameters:(number|string)[]=[];
  const include=(sql:string,...values:(number|string)[])=>{clauses.push(sql);parameters.push(...values);};
  if(excludedIds.length)include(`id NOT IN (${excludedIds.map(()=>'?').join(',')})`,...excludedIds);
  if(kind)include('kind=?',kind);
  for(const column of ['province','district','neighborhood'] as const)if(scope[column])include(`${column}=?`,scope[column]);
  if(region&&region!=='대한민국'){
    const prefix=region.toLowerCase()+'%';
    include("(province LIKE ? OR district LIKE ? OR neighborhood LIKE ? OR address LIKE ?)",prefix,prefix,prefix,'% '+prefix);
  }
  if(scope.bbox){
    const [west,south,east,north]=scope.bbox;
    include('lat BETWEEN ? AND ?',south,north);
    if(west<=east)include('lng BETWEEN ? AND ?',west,east);
    else include('(lng >= ? OR lng <= ?)',west,east);
  }
  const grams=new Set<string>();
  const keywords=tokens.filter(word=>word!=='대한민국'&&word!=='한국'&&!(kind===1&&foodWords.has(word))&&!(kind===2&&cafeWords.has(word)));
  for(const word of keywords){
    include('instr(search,?)>0',word);
    const letters=Array.from(word);
    for(let i=1;i<letters.length;i++)grams.add(letters[i-1]+letters[i]);
  }
  if(grams.size)include('dining_terms MATCH ?',[...grams].map(gram=>`"${gram}"`).join(' AND '));
  const from=grams.size?'dining_terms CROSS JOIN dining ON dining.rowid=dining_terms.rowid':'dining';
  return {from,where:clauses.length?'WHERE '+clauses.join(' AND '):'',parameters,hasKeywords:keywords.length>0};
}

export async function openDiningCatalog(dataDir:string) {
  try{await access(sources[0]);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;throw error;}
  await access(sources[1]);
  const filename=path.join(dataDir,'dining-20260930-v2.sqlite');
  await mkdir(dataDir,{recursive:true});
  try{await access(filename);}catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
    const temp=filename+'.'+randomUUID()+'.tmp';
    try{
      const parts=Readable.from((async function*(){for(const source of sources)yield* createReadStream(source)})());
      await pipeline(parts,createGunzip(),createWriteStream(temp,{flags:'wx'}));
      try{await rename(temp,filename);}catch(error){
        if(!['EEXIST','EPERM','EACCES'].includes((error as NodeJS.ErrnoException).code??''))throw error;
        await access(filename);
      }
    }finally{await rm(temp,{force:true});}
  }
  const db=new DatabaseSync(filename,{readOnly:true});
  const byId=db.prepare(`SELECT ${fields} FROM dining WHERE id=?`);
  const byPosition=db.prepare(`SELECT ${fields} FROM dining WHERE rowid=?`);
  const cafesWithVisitInfo=Array.from(seongsuCafeVisitInfo.keys()).flatMap(id=>{
    const row=byId.get(id),place=row&&mapRow(row);
    return place?.cafeVisitInfo?[place]:[];
  });
  const cafeIds=cafesWithVisitInfo.map(place=>place.id.slice(prefix.length));
  return {
    close:()=>db.close(),
    cafesWithVisitInfo,
    find(id:string) {
      if(!id.startsWith(prefix))return undefined;
      const row=byId.get(id.slice(prefix.length));
      return row&&mapRow(row);
    },
    search(scope:TourismScope,offset:number,limit:number,markerLimit:number,region?:string,excludeCafesWithVisitInfo=false) {
      const filter=diningFilter(scope,region,excludeCafesWithVisitInfo?cafeIds:[]);
      if(!filter)return;
      const {from,where,parameters,hasKeywords}=filter;
      const extent=db.prepare(`SELECT COUNT(*) AS total,MIN(lng) AS west,MIN(lat) AS south,MAX(lng) AS east,MAX(lat) AS north FROM ${from} ${where}`).get(...parameters)!;
      const total=Number(extent.total);
      const bounds=total?[Number(extent.west),Number(extent.south),Number(extent.east),Number(extent.north)] as MapBounds:null;
      if(!total)return {total,bounds,items:[],markers:[]};
      const order: string[]=[], rankParams:(number|string)[]=[];
      if(hasKeywords){
        order.push("CASE WHEN lower(name)=? THEN 0 WHEN instr(lower(name),?)=1 THEN 1 ELSE 2 END");
        rankParams.push(scope.query.toLowerCase(),scope.query.toLowerCase());
      }
      if(scope.bbox&&scope.bbox[0]<=scope.bbox[2]){
        const [west,south,east,north]=scope.bbox;
        order.push('abs(lat-?)+0.8*abs(lng-?)');
        rankParams.push((south+north)/2,(west+east)/2);
      }
      const find=(sorting:string,args:(string|number)[],take:number,skip=0)=>take>0
        ?db.prepare(`SELECT ${fields} FROM ${from} ${where} ORDER BY ${sorting} LIMIT ? OFFSET ?`).all(...parameters,...args,take,skip).map(mapRow)
        :[];
      // Sort regional results using the spatial index, then load only the chosen cards.
      const spatialOnly=scope.bbox&&order.length&&!hasKeywords;
      const findSpatial=(sorting:string,args:(number|string)[],take:number,skip=0)=>take>0
        ?db.prepare(`SELECT rowid AS position FROM dining INDEXED BY dining_kind_lat ${where} ORDER BY ${sorting},rowid LIMIT ? OFFSET ?`)
          .all(...parameters,...args,take,skip).map(row=>mapRow(byPosition.get(Number(row.position))!))
        :[];
      const items=spatialOnly?findSpatial(order.join(','),rankParams,limit,offset):find([...order,'name','id'].join(','),rankParams,limit,offset);
      // Keep the first card pins and spread the remaining slots over the returned area.
      const leads=offset===0?items.slice(0,markerLimit):[];
      const sample=spatialOnly?findSpatial('(rowid*7919)%104729',[],markerLimit):find('sample,dining.rowid',[],markerLimit);
      const markers=[...new Map([...leads,...sample].map(p=>[p.id,p])).values()].slice(0,markerLimit);
      return {total,bounds,items,markers};
    },
  };
}
export type DiningCatalog=NonNullable<Awaited<ReturnType<typeof openDiningCatalog>>>;
