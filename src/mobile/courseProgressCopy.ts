import type {TravelLanguage} from './travelPreferences';

export const courseProgressCopy={
  ko:{resume:'이어서 보기',count:(done:string,total:string)=>`${total}곳 중 ${done}곳 방문`,done:'코스 완료',check:'방문 완료',undo:'방문 체크 취소',review:'방문 후기 남기기',device:'날짜, 메모, 방문 체크는 이 기기에 저장돼요.'},
  en:{resume:'Resume trip',count:(done:string,total:string)=>`${done} of ${total} stops visited`,done:'Route complete',check:'Mark as visited',undo:'Undo visit',review:'Leave a visit report',device:'Dates, notes and visit checkmarks are saved on this device.'},
  ja:{resume:'続きから見る',count:(done:string,total:string)=>`${total}か所中${done}か所を訪問`,done:'ルート完了',check:'訪問済みにする',undo:'訪問済みを取り消す',review:'訪問レポートを書く',device:'日付、メモ、訪問状況はこの端末に保存されます。'},
  'zh-Hans':{resume:'继续行程',count:(done:string,total:string)=>`已到访 ${done}/${total} 处`,done:'路线已完成',check:'标记为已到访',undo:'取消到访标记',review:'填写到访心得',device:'日期、笔记和到访标记保存在此设备。'},
  'zh-Hant':{resume:'繼續行程',count:(done:string,total:string)=>`已造訪 ${done}/${total} 處`,done:'路線已完成',check:'標記為已造訪',undo:'取消造訪標記',review:'填寫到訪心得',device:'日期、筆記和造訪標記儲存在此裝置。'},
} satisfies Record<TravelLanguage,unknown>;
