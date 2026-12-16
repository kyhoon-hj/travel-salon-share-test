import type {TravelLanguage} from './travelPreferences';
import {PLACE_ORIGINS} from './g1MapStyle';
import {PLACE_THEMES,type PlaceThemeId} from './placeThemes';

export const mapSearchCopy = {
  ko:{title:'장소 탐색',theme:'테마 여행',input:'어떤 곳을 찾고 있나요?',source:'장소 출처',all:'전체 장소',...PLACE_ORIGINS,conditions:'지역·편의시설 조건으로 찾기',sentence:'문장으로 찾기',results:(n:string)=>`${n}곳을 찾았어요`,map:(n:string)=>`지도에 ${n}곳 보기`,searching:'장소를 찾고 있어요…',empty:'검색 결과가 없어요. 지역이나 조건을 바꿔 보세요.',error:'장소를 불러오지 못했어요. 다시 시도해 주세요.',retry:'다시 시도',more:'더 보기',location:'현재 위치를 확인하고 있어요.',current:'현재 지도',nearby:'내 위치 주변',around:(name:string)=>`${name} 주변`,details:'분위기나 시설은 장소 자료에 적힌 내용만 카드에 표시해요.',examples:['의왕에서 아이랑 갈 만한 곳','성수에서 조용한 카페 찾아줘','부산에서 야경이 예쁜 곳']},
  en:{title:'Explore places',theme:'Explore by theme',input:'What are you looking for?',source:'Place source',all:'All places',salon:'Travel Salon guide',traveler:'Shared by travelers',conditions:'Region and facility filters',sentence:'Search in your own words',results:(n:string)=>`${n} places found`,map:(n:string)=>`Show ${n} places on map`,searching:'Finding places…',empty:'No places found. Try another area or search term.',error:'Could not load places. Try again.',retry:'Try again',more:'See more',location:'Finding your location…',current:'Current map',nearby:'Near me',around:(name:string)=>`Near ${name}`,details:'Amenities and atmosphere badges use details in the place listing.',examples:['Cafes in Seoul','Museums in Tokyo','Parks near me']},
  ja:{title:'場所を探す',theme:'テーマで探す',input:'どんな場所を探していますか？',source:'場所の情報源',all:'すべての場所',salon:'旅行サロンの案内',traveler:'旅行者の投稿',conditions:'地域・施設で絞り込む',sentence:'文章で検索',results:(n:string)=>`${n}件の場所が見つかりました`,map:(n:string)=>`${n}件を地図で表示`,searching:'場所を検索しています…',empty:'見つかりませんでした。地域や検索語を変えてみてください。',error:'場所を読み込めませんでした。',retry:'再試行',more:'もっと見る',location:'現在地を確認しています…',current:'表示中の地図',nearby:'現在地周辺',around:(name:string)=>`${name}周辺`,details:'設備や雰囲気は掲載情報に基づいて表示します。',examples:['ソウルのカフェ','東京の美術館','近くの公園']},
  'zh-Hans':{title:'探索地点',theme:'按主题探索',input:'想找什么地方？',source:'地点来源',all:'全部地点',salon:'旅行沙龙指南',traveler:'旅行者分享',conditions:'按地区或设施筛选',sentence:'用一句话搜索',results:(n:string)=>`找到 ${n} 个地点`,map:(n:string)=>`在地图上显示 ${n} 个地点`,searching:'正在查找地点…',empty:'没有找到地点。请换个地区或搜索词。',error:'无法加载地点，请重试。',retry:'重试',more:'查看更多',location:'正在获取您的位置…',current:'当前地图',nearby:'我附近',around:(name:string)=>`${name} 附近`,details:'设施和氛围按地点资料显示。',examples:['首尔的咖啡馆','东京的美术馆','附近的公园']},
  'zh-Hant':{title:'探索地點',theme:'依主題探索',input:'想找什麼地方？',source:'地點來源',all:'所有地點',salon:'旅行沙龍指南',traveler:'旅客分享',conditions:'依地區或設施篩選',sentence:'用一句話搜尋',results:(n:string)=>`找到 ${n} 個地點`,map:(n:string)=>`在地圖上顯示 ${n} 個地點`,searching:'正在尋找地點…',empty:'找不到地點。請換個地區或搜尋詞。',error:'無法載入地點，請重試。',retry:'重試',more:'查看更多',location:'正在取得您的位置…',current:'目前地圖',nearby:'我附近',around:(name:string)=>`${name} 附近`,details:'設施和氛圍依地點資料顯示。',examples:['首爾的咖啡館','東京的美術館','附近的公園']},
} satisfies Record<TravelLanguage,unknown>;

const themeLabels:Record<Exclude<TravelLanguage,'ko'>,Record<PlaceThemeId,string>> = {
  en:{photo:'Photo spots',food:'Food',cafe:'Cafes',walk:'Walks and picnics',culture:'Museums and exhibitions',night:'Night views',heritage:'History and heritage',events:'Events'},
  ja:{photo:'撮影スポット',food:'グルメ',cafe:'カフェ',walk:'散歩・ピクニック',culture:'美術館・展示',night:'夜景・展望',heritage:'歴史・伝統',events:'イベント'},
  'zh-Hans':{photo:'拍照地点',food:'美食',cafe:'咖啡馆',walk:'散步与野餐',culture:'展览与博物馆',night:'夜景与观景',heritage:'历史与传统',events:'活动'},
  'zh-Hant':{photo:'拍照地點',food:'美食',cafe:'咖啡館',walk:'散步與野餐',culture:'展覽與博物館',night:'夜景與觀景',heritage:'歷史與傳統',events:'活動'},
};
export const themeLabel=(theme:PlaceThemeId,language:TravelLanguage)=>language==='ko'?PLACE_THEMES[theme].label:themeLabels[language][theme];

export const searchConditionCopy = {
  ko:{only:'조건이 확인된 곳만',summary:(n:string)=>'모든 조건이 확인된 곳 '+n+'곳',matched:'자료에서 확인',unknown:'정보 없음',empty:'모든 조건을 확인할 수 있는 곳이 없어요. 필터를 끄면 정보가 아직 없는 장소도 둘러볼 수 있어요.',facility:'이름이 일치하는 공공시설'},
  en:{only:'Only places with all details',summary:(n:string)=>n==='1'?'1 place has all requested details':`${n} places have all requested details`,matched:'Listed',unknown:'No information',empty:'No places list all the requested details. Turn off the filter to see places with missing information.',facility:'Public facilities matching the name'},
  ja:{only:'すべての条件を確認できる場所',summary:(n:string)=>'すべての条件を確認できる場所は'+n+'件',matched:'掲載情報に記載',unknown:'情報なし',empty:'すべての条件を確認できる場所がありません。フィルターを解除すると、情報が未掲載の場所も探せます。',facility:'名前が一致する公共施設'},
  'zh-Hans':{only:'仅显示满足所有条件的地点',summary:(n:string)=>n+' 个地点的资料满足所有条件',matched:'资料已注明',unknown:'暂无资料',empty:'没有地点同时注明所有条件。关闭筛选可查看资料不完整的地点。',facility:'名称匹配的公共设施'},
  'zh-Hant':{only:'僅顯示符合所有條件的地點',summary:(n:string)=>n+' 個地點的資料符合所有條件',matched:'資料已註明',unknown:'暫無資料',empty:'沒有地點同時註明所有條件。關閉篩選可查看資料不完整的地點。',facility:'名稱相符的公共設施'},
} satisfies Record<TravelLanguage,unknown>;

const conditionLabels:Record<Exclude<TravelLanguage,'ko'>,Record<string,string>>={
  en:{'조용한 분위기':'Quiet setting','주차 가능':'Parking','반려동물 동반':'Pets allowed','휠체어 접근':'Wheelchair access','현지인 추천':'Local recommendations'},
  ja:{'조용한 분위기':'静かな環境','주차 가능':'駐車可','반려동물 동반':'ペット同伴','휠체어 접근':'車いす対応','현지인 추천':'地元のおすすめ'},
  'zh-Hans':{'조용한 분위기':'安静环境','주차 가능':'可停车','반려동물 동반':'可带宠物','휠체어 접근':'轮椅通行','현지인 추천':'本地人推荐'},
  'zh-Hant':{'조용한 분위기':'安靜環境','주차 가능':'可停車','반려동물 동반':'可帶寵物','휠체어 접근':'輪椅通行','현지인 추천':'在地人推薦'},
};
export const searchConditionLabel=(condition:string,language:TravelLanguage)=>language==='ko'?condition:conditionLabels[language][condition]??condition;

export const placeActionCopy = {
  ko:{details:'장소 정보',back:'검색 결과로 돌아가기',bookmark:'가고 싶은 곳에 저장',unbookmark:'가고 싶은 곳에서 해제',around:'이 명소 주변 보기',map:'지도에서 보기',map3d:'이 장소를 3D로 보기',route:'길찾기',clear:'조건 지우기'},
  en:{details:'Place details',back:'Back to search results',bookmark:'Save to places I want to visit',unbookmark:'Remove from saved places',around:'Explore nearby',map:'Show on map',map3d:'View in 3D',route:'Directions',clear:'Clear filters'},
  ja:{details:'場所の詳細',back:'検索結果に戻る',bookmark:'行きたい場所に保存',unbookmark:'保存した場所から削除',around:'周辺の場所を見る',map:'地図で表示',map3d:'3Dで表示',route:'ルート検索',clear:'絞り込みを解除'},
  'zh-Hans':{details:'地点详情',back:'返回搜索结果',bookmark:'保存至想去的地点',unbookmark:'取消收藏此地点',around:'探索附近地点',map:'在地图上查看',map3d:'查看 3D 地图',route:'路线规划',clear:'清除筛选'},
  'zh-Hant':{details:'地點詳情',back:'返回搜尋結果',bookmark:'儲存至想去的地點',unbookmark:'取消收藏此地點',around:'探索附近地點',map:'在地圖上查看',map3d:'查看 3D 地圖',route:'路線規劃',clear:'清除篩選'},
} satisfies Record<TravelLanguage,unknown>;
export const bookingDiscoveryCopy = {
  ko: {filter:'예약 요청',badge:'예약 요청 가능',empty:'이 조건에서 예약 요청을 받는 장소를 찾지 못했어요.',mapEmpty:'지도를 옮기거나 다른 지역을 검색해 보세요.'},
  en: {filter:'Booking requests',badge:'Accepts booking requests',empty:'No places match your filters and accept booking requests.',mapEmpty:'Move the map or search another area.'},
  ja: {filter:'予約リクエスト',badge:'予約リクエスト受付中',empty:'条件に合う予約リクエスト受付中の場所が見つかりませんでした。',mapEmpty:'地図を動かすか、別の地域を検索してください。'},
  'zh-Hans': {filter:'预约申请',badge:'接受预约申请',empty:'未找到符合条件且接受预约申请的地点。',mapEmpty:'请移动地图或搜索其他地区。'},
  'zh-Hant': {filter:'預約申請',badge:'接受預約申請',empty:'找不到符合條件且接受預約申請的地點。',mapEmpty:'請移動地圖或搜尋其他地區。'},
} satisfies Record<TravelLanguage,{filter:string;badge:string;empty:string;mapEmpty:string}>;
