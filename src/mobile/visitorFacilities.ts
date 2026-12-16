export const FACILITY_KINDS = ['airport','terminal','rail','metro','cityHall','diplomatic','residentCenter','foreignHelp','touristInfo','police','hospital'] as const;
export type FacilityKind = typeof FACILITY_KINDS[number];
export type VisitorFacility = {kind:FacilityKind; phone?:string; languages?:string[]; emergencyCare?:true};

export function isFacilityKind(value:string):value is FacilityKind {
  return FACILITY_KINDS.some(kind=>kind===value);
}

export function hasInternationalFacilities(kind:FacilityKind){
  return kind==='cityHall'||kind==='diplomatic'||isTravelSafetyFacility(kind);
}

export function isTravelSafetyFacility(kind:unknown):kind is 'police'|'hospital' {
  return kind==='police'||kind==='hospital';
}

export const consularHelpNumber='+82-2-3210-0404';

export const safetyFacilityCopy={
  ko:{hospital:'병원',emergency:'응급의료기관',availability:'방문 전 진료·응급실 이용 가능 여부를 확인하세요.',policeCall:'한국 경찰 신고 112',medicalCall:'한국 구급 신고 119'},
  en:{hospital:'Hospital',emergency:'Emergency care facility',availability:'Check whether the facility can provide care before visiting.',policeCall:'Police in South Korea · 112',medicalCall:'Ambulance in South Korea · 119'},
  ja:{hospital:'病院',emergency:'救急医療機関',availability:'受診前に診療・救急外来の受け入れ状況をご確認ください。',policeCall:'韓国の警察 · 112',medicalCall:'韓国の救急車 · 119'},
  'zh-Hans':{hospital:'医院',emergency:'急诊医疗机构',availability:'就诊前请确认医院或急诊科能否接诊。',policeCall:'韩国报警电话 · 112',medicalCall:'韩国急救电话 · 119'},
  'zh-Hant':{hospital:'醫院',emergency:'急診醫療機構',availability:'就醫前請確認醫院或急診是否可以收治。',policeCall:'韓國報警電話 · 112',medicalCall:'韓國急救電話 · 119'},
} as const;

export const visitorHelpCopy={
  ko:{coverage:'등록된 국내외 시설을 표시해요.',visit:'방문 전 담당 공관과 업무시간을 공식 안내에서 확인하세요.',hotline:'한국 국민 영사안전콜센터'},
  en:{coverage:'Shows listed facilities in Korea and abroad.',visit:'Check jurisdiction and opening hours with the office before visiting.',hotline:'Consular hotline for Korean nationals'},
  ja:{coverage:'韓国内外の登録施設を表示します。',visit:'訪問前に管轄と受付時間を公式案内で確認してください。',hotline:'韓国国民向け領事安全コールセンター'},
  'zh-Hans':{coverage:'显示收录的韩国境内外设施。',visit:'到访前请通过官方渠道确认管辖范围与办公时间。',hotline:'韩国公民领事服务热线'},
  'zh-Hant':{coverage:'顯示收錄的韓國境內外設施。',visit:'到訪前請透過官方管道確認管轄範圍與辦公時間。',hotline:'韓國公民領事服務專線'},
} as const;

export const facilityCopy = {
  ko:{heading:'편의시설',searchKind:'장소 종류',sights:'명소 전체',locate:'여행샬롱 지도에서 보기',airport:'공항',terminal:'버스터미널',rail:'KTX·기차역',metro:'지하철·광역철도',cityHall:'시청·구청',diplomatic:'대사관·영사',residentCenter:'주민센터',foreignHelp:'외국인 도움센터',touristInfo:'관광안내소',police:'경찰서·파출소',hospital:'병원·응급실',empty:(name:string)=>`이 화면에 ${name} 정보가 없어요.`,move:'지도를 옮겨 다른 지역을 찾아보세요.',near:'가까운 곳으로 이동',area:'국내 시설 위치를 제공해요.',call:'전화',languages:'안내 언어',share:'SNS 공유',close:'닫기'},
  en:{heading:'Facilities',searchKind:'Place type',sights:'All attractions',locate:'Show on Travel Salon map',airport:'Airports',terminal:'Bus terminals',rail:'KTX & rail',metro:'Metro & commuter rail',cityHall:'City offices',diplomatic:'Embassies & consulates',residentCenter:'Community offices',foreignHelp:'Support for foreign residents',touristInfo:'Tourist information',police:'Police stations',hospital:'Hospitals & emergency care',empty:(name:string)=>`No ${name.toLowerCase()} in this view.`,move:'Move the map to search another area.',near:'Go to the nearest location',area:'Facility locations are available in South Korea.',call:'Call',languages:'Languages',share:'Share',close:'Close'},
  ja:{heading:'公共施設',searchKind:'場所の種類',sights:'観光スポットすべて',locate:'旅行サロンの地図で見る',airport:'空港',terminal:'バスターミナル',rail:'KTX・鉄道駅',metro:'地下鉄・広域鉄道',cityHall:'市役所・区役所',diplomatic:'大使館・領事窓口',residentCenter:'住民センター',foreignHelp:'外国人支援センター',touristInfo:'観光案内所',police:'警察署・交番',hospital:'病院・救急外来',empty:(name:string)=>`この範囲に${name}の情報がありません。`,move:'地図を動かして別の地域を探してください。',near:'最寄りの場所へ移動',area:'韓国内の施設情報を表示します。',call:'電話',languages:'対応言語',share:'共有',close:'閉じる'},
  'zh-Hans':{heading:'公共设施',searchKind:'地点类型',sights:'所有景点',locate:'在旅行沙龙地图上查看',airport:'机场',terminal:'客运汽车站',rail:'KTX·火车站',metro:'地铁·广域铁路',cityHall:'市政府·区政府',diplomatic:'大使馆·领事服务',residentCenter:'居民服务中心',foreignHelp:'外国居民援助中心',touristInfo:'游客信息中心',police:'警察局',hospital:'医院和急诊',empty:(name:string)=>`当前地图范围内没有${name}。`,move:'移动地图以查找其他地区。',near:'前往最近地点',area:'提供韩国境内的设施位置。',call:'致电',languages:'服务语言',share:'分享',close:'关闭'},
  'zh-Hant':{heading:'公共設施',searchKind:'地點類型',sights:'所有景點',locate:'在旅行沙龍地圖上查看',airport:'機場',terminal:'客運車站',rail:'KTX·火車站',metro:'捷運·廣域鐵路',cityHall:'市政府·區公所',diplomatic:'大使館·領事服務',residentCenter:'居民服務中心',foreignHelp:'外籍居民支援中心',touristInfo:'旅遊服務中心',police:'警察局',hospital:'醫院與急診',empty:(name:string)=>`目前地圖範圍內沒有${name}。`,move:'移動地圖以查找其他地區。',near:'前往最近地點',area:'提供韓國境內的設施位置。',call:'致電',languages:'服務語言',share:'分享',close:'關閉'},
} as const;
