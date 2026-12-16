import type {TravelLanguage} from './travelPreferences';

export const courseStopPlanCopy={
  ko:{edit:'시간·메모',arrival:'도착 예정',note:'내 방문 메모',example:'예: 역 2번 출구에서 만나기'},
  en:{edit:'Time & note',arrival:'Planned arrival',note:'My visit note',example:'E.g. Meet at station exit 2'},
  ja:{edit:'時刻・メモ',arrival:'到着予定',note:'自分用メモ',example:'例：駅の2番出口で待ち合わせ'},
  'zh-Hans':{edit:'时间和笔记',arrival:'计划到达',note:'我的到访笔记',example:'例如：在车站2号出口见面'},
  'zh-Hant':{edit:'時間與筆記',arrival:'預計抵達',note:'我的造訪筆記',example:'例如：在車站2號出口見面'},
} satisfies Record<TravelLanguage,Record<string,string>>;
