import type {TravelLanguage} from './travelPreferences';
import type {Coord} from './types';

export const nearbyDataCopy={
  ko:{forecastFor:'예보 대상',forecastUpdated:'예보 갱신',source:'출처',trafficMap:'교통 지도',positions:'정류장·역 위치 자료',arrivalNote:'도착 예정 시간은 제공되지 않아요.',transitLoading:'주변 정류장과 역을 찾고 있어요.',bus:'버스 정류장',rail:'수도권 지하철역',emptyBus:'가까운 버스 정류장 자료가 없어요.',emptyRail:'이 주변에 수도권 지하철역 자료가 없어요.',datasetDate:'자료 기준일',retry:'다시 불러오기',transitError:'교통 정보를 불러오지 못했어요.',eventNear:'가까운 행사',eventAll:'대한민국 전체 행사',eventMore:'행사 더 보기',eventLoading:'행사 일정을 확인하고 있어요.',eventEmpty:'현재 제공된 행사 일정이 없어요.',eventEmptyNear:'가까운 행사가 없어요. 대한민국 전체 행사에서 찾아보세요.',eventError:'행사 일정을 불러오지 못했어요.',eventStale:'최근 받은 일정이에요. 최신 일정을 가져오지 못했어요.',eventReceived:'앱에서 받은 시각',eventDetail:'행사 상세',eventDate:'일정',eventPlace:'장소',eventPlaceMissing:'장소 정보 미제공',eventDescriptionMissing:'제공처에서 상세 소개를 아직 제공하지 않았어요.',eventMap:'지도에서 행사 위치 보기',image:'사진',today:'행사 기간 중'},
  en:{forecastFor:'Forecast for',forecastUpdated:'Forecast updated',source:'Source',trafficMap:'Transit map',positions:'Stop and station locations',arrivalNote:'Arrival times are unavailable.',transitLoading:'Finding nearby stops and stations…',bus:'Bus stops',rail:'Greater Seoul metro stations',emptyBus:'No nearby bus stops were found.',emptyRail:'No Greater Seoul metro stations were found here.',datasetDate:'Dataset date',retry:'Try again',transitError:'Could not load transit information.',eventNear:'Nearby events',eventAll:'All events in Korea',eventMore:'More events',eventLoading:'Checking event schedules…',eventEmpty:'No events are currently listed.',eventEmptyNear:'No events nearby. Browse all events in Korea.',eventError:'Could not load event schedules.',eventStale:'Showing the last received schedules. The latest update is unavailable.',eventReceived:'Received by the app',eventDetail:'Event details',eventDate:'Dates',eventPlace:'Venue',eventPlaceMissing:'Venue unavailable',eventDescriptionMissing:'The provider has not supplied a description yet.',eventMap:'View event on map',image:'Photo',today:'Within event dates'},
  ja:{forecastFor:'予報対象',forecastUpdated:'予報更新',source:'出典',trafficMap:'交通マップ',positions:'停留所・駅の位置情報',arrivalNote:'到着予定時刻は提供されていません。',transitLoading:'近くの停留所と駅を検索中…',bus:'バス停',rail:'首都圏の地下鉄駅',emptyBus:'近くのバス停情報がありません。',emptyRail:'近くの首都圏地下鉄駅情報がありません。',datasetDate:'データ基準日',retry:'再読み込み',transitError:'交通情報を読み込めませんでした。',eventNear:'近くのイベント',eventAll:'韓国の全イベント',eventMore:'イベントをもっと見る',eventLoading:'イベント日程を確認中…',eventEmpty:'掲載されているイベントがありません。',eventEmptyNear:'近くのイベントはありません。韓国の全イベントをご覧ください。',eventError:'日程を読み込めませんでした。',eventStale:'前回受信した日程です。最新情報を取得できませんでした。',eventReceived:'アプリの受信時刻',eventDetail:'イベント詳細',eventDate:'日程',eventPlace:'会場',eventPlaceMissing:'会場情報なし',eventDescriptionMissing:'提供元からの詳細紹介はまだありません。',eventMap:'イベント会場を地図で見る',image:'写真',today:'開催期間中'},
  'zh-Hans':{forecastFor:'预报时间',forecastUpdated:'预报更新',source:'来源',trafficMap:'交通地图',positions:'站点位置资料',arrivalNote:'暂无到站时间。',transitLoading:'正在查找附近站点…',bus:'公交站',rail:'首都圈地铁站',emptyBus:'未找到附近的公交站。',emptyRail:'未找到附近的首都圈地铁站。',datasetDate:'资料基准日期',retry:'重试',transitError:'无法加载交通信息。',eventNear:'附近活动',eventAll:'韩国全部活动',eventMore:'更多活动',eventLoading:'正在查看活动日程…',eventEmpty:'暂无活动日程。',eventEmptyNear:'附近暂无活动，可查看韩国全部活动。',eventError:'无法加载活动日程。',eventStale:'显示上次收到的日程，暂时无法更新。',eventReceived:'应用接收时间',eventDetail:'活动详情',eventDate:'日期',eventPlace:'地点',eventPlaceMissing:'暂无地点信息',eventDescriptionMissing:'来源方尚未提供详细介绍。',eventMap:'在地图上查看活动地点',image:'照片',today:'活动期间'},
  'zh-Hant':{forecastFor:'預報時間',forecastUpdated:'預報更新',source:'來源',trafficMap:'交通地圖',positions:'站點位置資料',arrivalNote:'暫無到站時間。',transitLoading:'正在搜尋附近站點…',bus:'公車站',rail:'首都圈地鐵站',emptyBus:'找不到附近的公車站。',emptyRail:'找不到附近的首都圈地鐵站。',datasetDate:'資料基準日期',retry:'重試',transitError:'無法載入交通資訊。',eventNear:'附近活動',eventAll:'韓國全部活動',eventMore:'更多活動',eventLoading:'正在確認活動日程…',eventEmpty:'暫無活動日程。',eventEmptyNear:'附近暫無活動，可查看韓國全部活動。',eventError:'無法載入活動日程。',eventStale:'顯示上次收到的日程，暫時無法更新。',eventReceived:'應用程式接收時間',eventDetail:'活動詳細資訊',eventDate:'日期',eventPlace:'地點',eventPlaceMissing:'暫無地點資訊',eventDescriptionMissing:'來源方尚未提供詳細介紹。',eventMap:'在地圖上查看活動地點',image:'照片',today:'活動期間'},
} satisfies Record<TravelLanguage,Record<string,string>>;

const skies=['맑음','구름 조금','구름 많음','흐림','비','비·눈','눈','소나기','천둥·번개','진눈깨비','안개','시간별 예보','예보'];
const translatedSkies:Record<Exclude<TravelLanguage,'ko'>,string[]>={
  en:['Clear','Partly cloudy','Mostly cloudy','Overcast','Rain','Rain and snow','Snow','Showers','Thunderstorms','Sleet','Fog','Hourly forecast','Forecast'],
  ja:['晴れ','晴れ時々曇り','曇りがち','曇り','雨','雨や雪','雪','にわか雨','雷雨','みぞれ','霧','時間別予報','予報'],
  'zh-Hans':['晴','少云','多云','阴','雨','雨夹雪','雪','阵雨','雷雨','雨夹雪','雾','逐小时预报','预报'],
  'zh-Hant':['晴','少雲','多雲','陰','雨','雨夾雪','雪','陣雨','雷雨','雨夾雪','霧','逐小時預報','預報'],
};
export const weatherSky=(sky:string,language:TravelLanguage)=>language==='ko'?sky:translatedSkies[language][skies.indexOf(sky)]??sky;

const countryZones=new Map(Object.entries({'대한민국':'Asia/Seoul','일본':'Asia/Tokyo','중화민국':'Asia/Taipei','대만':'Asia/Taipei','홍콩':'Asia/Hong_Kong',
  '싱가포르':'Asia/Singapore','태국':'Asia/Bangkok','베트남':'Asia/Ho_Chi_Minh','필리핀':'Asia/Manila','영국':'Europe/London','독일':'Europe/Berlin'}));
export const forecastCountryTimeZone=(country?:string)=>countryZones.get(country??'');

export function forecastTimeZone(place:Coord,fallback='UTC') {
  return place.lat>=32.8&&place.lat<=38.7&&place.lng>=124.4&&place.lng<=131?'Asia/Seoul':fallback;
}

export function travelDataTime(value:string,language:TravelLanguage,timeZone:string) {
  return new Intl.DateTimeFormat(language,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone,timeZoneName:'short'}).format(new Date(value));
}
