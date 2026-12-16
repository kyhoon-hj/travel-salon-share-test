import {useEffect, useState} from 'react';
import {DEFAULT_TOURISM_SCOPE} from './tourismTypes';
import {detectContentLanguage} from './contentTranslation';

export const languages = {ko:'한국어',en:'English',ja:'日本語','zh-Hans':'简体中文','zh-Hant':'繁體中文'} as const;
export type TravelLanguage = keyof typeof languages;
export type LanguagePreference = TravelLanguage | 'auto';
const regionSettingsKey = 'oneworld-travel-preferences';

export const destinations = {
  KR: {country:'대한민국', lat:37.5665,lng:126.978,timeZone:'Asia/Seoul', city:{ko:'서울',en:'Seoul',ja:'ソウル','zh-Hans':'首尔','zh-Hant':'首爾'}},
  JP: {country:'일본',lat:35.6812,lng:139.7671,timeZone:'Asia/Tokyo', city:{ko:'도쿄',en:'Tokyo',ja:'東京','zh-Hans':'东京','zh-Hant':'東京'}},
  TW: {country:'중화민국',lat:25.0478,lng:121.517,timeZone:'Asia/Taipei', city:{ko:'타이베이',en:'Taipei',ja:'台北','zh-Hans':'台北','zh-Hant':'臺北'}},
} as const;
export type Destination = keyof typeof destinations;
type Preferences = {language: LanguagePreference; destination: Destination};
const defaults: Preferences = {language:'auto',destination:'KR'};

export function detectTravelLanguage(preferred: readonly string[]): TravelLanguage {
  for(const item of preferred){
    const tag = item.toLowerCase();
    const base = tag.split('-')[0];
    if(base==='ko'||base==='en'||base==='ja') return base;
    if(base==='zh') return /^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(tag)?'zh-Hant':'zh-Hans';
  }
  return 'en';
}

function readPreferences(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(regionSettingsKey) || '{}');
    return {
      language: typeof value?.language==='string' && Object.hasOwn(languages,value.language) ? value.language : defaults.language,
      destination: typeof value?.destination==='string' && Object.hasOwn(destinations,value.destination) ? value.destination : defaults.destination,
    };
  } catch {return defaults;}
}

export function useTravelPreferences(){
  const [preferences,setPreferences] = useState(readPreferences);
  const [deviceLanguages,setDeviceLanguages] = useState(()=>navigator.languages.length?navigator.languages:[navigator.language]);
  useEffect(()=>{
    const refresh = ()=>setDeviceLanguages(navigator.languages.length?navigator.languages:[navigator.language]);
    window.addEventListener('languagechange',refresh);
    return ()=>window.removeEventListener('languagechange',refresh);
  },[]);
  useEffect(()=>{
    try {localStorage.setItem(regionSettingsKey,JSON.stringify(preferences));} catch { /* Keep the active selection for the session. */ }
  },[preferences]);
  const language = preferences.language==='auto' ? detectTravelLanguage(deviceLanguages) : preferences.language;
  const translationLanguage=preferences.language==='auto'?detectContentLanguage(deviceLanguages):preferences.language;
  return {preferences,language,translationLanguage,setPreferences};
}

export function countryLabel(language:TravelLanguage, destination:Destination){
  return new Intl.DisplayNames([language],{type:'region'}).of(destination) || destinations[destination].country;
}

export function destinationSearchScope(destination:Destination){
  return destination==='KR' ? DEFAULT_TOURISM_SCOPE : {...DEFAULT_TOURISM_SCOPE,area:'overseas' as const,country:destinations[destination].country};
}

const regionCities:Record<string,Partial<Record<TravelLanguage,string>>> = {
  seoul:destinations.KR.city,
  suwon:{en:'Suwon',ja:'水原','zh-Hans':'水原','zh-Hant':'水原'},
  uijeongbu:{en:'Uijeongbu',ja:'議政府','zh-Hans':'议政府','zh-Hant':'議政府'},
  incheon:{en:'Incheon',ja:'仁川','zh-Hans':'仁川','zh-Hant':'仁川'},
  busan:{en:'Busan',ja:'釜山','zh-Hans':'釜山','zh-Hant':'釜山'},
  jeju:{en:'Jeju',ja:'済州','zh-Hans':'济州','zh-Hant':'濟州'},
};
export const regionLabel=(region:{id:string;name:string}, language:TravelLanguage)=>regionCities[region.id]?.[language] ?? region.name;

export function formatForecastTime(value:string,language:TravelLanguage,timeZone:string){
  const time=Date.parse(value);
  return Number.isFinite(time) ? new Intl.DateTimeFormat(language,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone,timeZoneName:'short'}).format(time) : '';
}

export const searchCopy = {
  ko:{close:'닫기', input:'명소 이름 또는 지역 검색', domestic:'국내', overseas:'해외', all:'전체', country:'국가', region:'도시·지역', saved:'장소 이름과 주소는 제공처의 표기를 사용해요.'},
  en:{close:'Close', input:'Search by place or area', domestic:'South Korea', overseas:'Outside South Korea', all:'All', country:'Country', region:'City or region', saved:'Place names and addresses use the source’s original text.'},
  ja:{close:'閉じる', input:'観光地名または地域で検索', domestic:'韓国', overseas:'韓国以外', all:'すべて', country:'国・地域', region:'都市・地域', saved:'施設名や住所は提供元の表記で表示します。'},
  'zh-Hans':{close:'关闭', input:'按景点名称或地区搜索', domestic:'韩国', overseas:'韩国以外', all:'全部', country:'国家或地区', region:'城市或地区', saved:'地点名称及地址按来源原文显示。'},
  'zh-Hant':{close:'關閉', input:'依景點名稱或地區搜尋', domestic:'韓國', overseas:'韓國以外', all:'全部', country:'國家或地區', region:'城市或地區', saved:'地點名稱及地址依來源原文顯示。'},
} as const;

export const unavailableTransit = {ko:'국내 위치를 고르면 주변 교통을 볼 수 있어요.',en:'Nearby bus and subway listings are available in South Korea.',ja:'周辺のバス停と地下鉄の情報は韓国で利用できます。','zh-Hans':'韩国境内提供附近公交车站和地铁站信息。','zh-Hant':'韓國境內提供附近公車站及地鐵站資訊。'} as const;

export const mapControlCopy = {
  ko:{tools:'지도 도구',locate:'내 위치로 이동',flag:'깃발로 기록하기'},
  en:{tools:'Map tools',locate:'Go to my location',flag:'Add a map pin'},
  ja:{tools:'地図ツール',locate:'現在地へ移動',flag:'地図に記録する'},
  'zh-Hans':{tools:'地图工具',locate:'前往我的位置',flag:'添加地图标记'},
  'zh-Hant':{tools:'地圖工具',locate:'前往我的位置',flag:'新增地圖標記'},
} as const;

export const copy = {
  ko:{brand:'여행샬롱',home:'여행',map:'지도',nearby:'주변',mine:'내 사진',nav:'주 메뉴',settings:'여행 설정',language:'화면 언어',device:'기기 언어 사용',destination:'여행 국가',done:'완료',city:'주변 정보 지역',mapLocation:'지도 위치',search:'장소·주소 검색',find:'명소 찾기',mapExplore:'지도에서 여행지 찾기',album:'내 여행 앨범',journal:'여행자의 사진첩',journalText:'사진에서 다음 여행지를 찾아봐요.',albumText:'사진을 모으고 그날의 길을 돌아봐요.',weather:'날씨',events:'행사',traffic:'교통',eventsHeading:'열리는 행사',trafficHeading:'주변 교통',travelInfo:(name:string)=>`${name} 여행 정보`,noOverseasEvents:'이 지역에 등록된 행사 일정이 아직 없어요.',early:'일부 화면과 현지 자료는 원문으로 표시돼요.'},
  en:{brand:'Travel Salon',home:'Travel',map:'Map',nearby:'Nearby',mine:'My Photos',nav:'Main menu',settings:'Travel settings',language:'App language',device:'Use device language',destination:'Destination',done:'Done',city:'Nearby information area',mapLocation:'Map location',search:'Search places or addresses',find:'Find places',mapExplore:'Explore destinations on the map',album:'My travel album',journal:'Travel photo journal',journalText:'Find your next stop through travel photos.',albumText:'Keep photos and revisit your journey.',weather:'Weather',events:'Events',traffic:'Transit',eventsHeading:'What’s on',trafficHeading:'Nearby transit',travelInfo:(name:string)=>`Travel information for ${name}`,noOverseasEvents:'Event schedules are not available for this area yet.',early:'Some screens and local information are shown in their original language.'},
  ja:{brand:'トラベルサロン',home:'旅',map:'地図',nearby:'周辺',mine:'マイ写真',nav:'メインメニュー',settings:'旅行設定',language:'表示言語',device:'端末の言語を使う',destination:'旅行先の国・地域',done:'完了',city:'周辺情報の地域',mapLocation:'地図上の位置',search:'場所・住所を検索',find:'観光地を探す',mapExplore:'地図で旅行先を探す',album:'マイ旅行アルバム',journal:'旅のフォトアルバム',journalText:'旅の写真から次の行き先を見つけましょう。',albumText:'写真を集めて旅を振り返りましょう。',weather:'天気',events:'イベント',traffic:'交通',eventsHeading:'イベント情報',trafficHeading:'周辺の交通',travelInfo:(name:string)=>`${name}の旅行情報`,noOverseasEvents:'この地域のイベント日程はまだ登録されていません。',early:'一部の画面や現地情報は原文で表示されます。'},
  'zh-Hans':{brand:'旅行沙龙',home:'旅行',map:'地图',nearby:'附近',mine:'我的照片',nav:'主菜单',settings:'旅行设置',language:'显示语言',device:'使用设备语言',destination:'旅行目的地',done:'完成',city:'周边信息地区',mapLocation:'地图位置',search:'搜索地点或地址',find:'查找景点',mapExplore:'在地图上探索目的地',album:'我的旅行相册',journal:'旅行相册',journalText:'从旅行照片发现下一个目的地。',albumText:'收藏照片，重温旅程。',weather:'天气',events:'活动',traffic:'交通',eventsHeading:'活动信息',trafficHeading:'附近交通',travelInfo:(name:string)=>`${name}旅行信息`,noOverseasEvents:'此地区暂无已收录的活动日程。',early:'部分页面及当地资料会以原文显示。'},
  'zh-Hant':{brand:'旅行沙龍',home:'旅行',map:'地圖',nearby:'附近',mine:'我的照片',nav:'主選單',settings:'旅行設定',language:'顯示語言',device:'使用裝置語言',destination:'旅行目的地',done:'完成',city:'周邊資訊地區',mapLocation:'地圖位置',search:'搜尋地點或地址',find:'尋找景點',mapExplore:'在地圖上探索目的地',album:'我的旅行相簿',journal:'旅行相簿',journalText:'從旅行照片發現下一個目的地。',albumText:'收藏照片，重溫旅程。',weather:'天氣',events:'活動',traffic:'交通',eventsHeading:'活動資訊',trafficHeading:'附近交通',travelInfo:(name:string)=>`${name}旅遊資訊`,noOverseasEvents:'此地區尚無已收錄的活動日程。',early:'部分頁面及當地資料會以原文顯示。'},
} satisfies Record<TravelLanguage,unknown>;
