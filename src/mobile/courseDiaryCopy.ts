import type {TravelLanguage} from './travelPreferences';

export const courseDiaryCopy={
  ko:{write:'방문 기록으로 일기 쓰기',source:'코스 방문 장소',imported:(count:number)=>`체크한 장소 ${count}곳을 코스 순서대로 가져왔어요.`,
    partial:(selected:number,total:number)=>`방문 장소 ${total}곳 중 앞의 ${selected}곳을 담았어요. 코스 방문 장소에서 바꿀 수 있어요.`},
  en:{write:'Write a diary from this trip',source:'Visited course stops',imported:(count:number)=>`Added ${count} checked stops in itinerary order.`,
    partial:(selected:number,total:number)=>`Added the first ${selected} of ${total} visited stops. You can change the selection under Visited course stops.`},
  ja:{write:'訪問記録から日記を書く',source:'コースの訪問先',imported:(count:number)=>`訪問済みの${count}か所をコース順に追加しました。`,
    partial:(selected:number,total:number)=>`訪問先${total}か所のうち最初の${selected}か所を追加しました。コースの訪問先から選び直せます。`},
  'zh-Hans':{write:'用到访记录写日记',source:'路线到访地点',imported:(count:number)=>`已按路线顺序添加 ${count} 个标记为已到访的地点。`,
    partial:(selected:number,total:number)=>`已添加 ${total} 个到访地点中的前 ${selected} 个。可在路线到访地点中更改。`},
  'zh-Hant':{write:'用造訪紀錄寫日記',source:'路線造訪地點',imported:(count:number)=>`已按路線順序加入 ${count} 個標記為已造訪的地點。`,
    partial:(selected:number,total:number)=>`已加入 ${total} 個造訪地點中的前 ${selected} 個。可在路線造訪地點中更改。`},
} satisfies Record<TravelLanguage,{write:string;source:string;imported:(count:number)=>string;partial:(selected:number,total:number)=>string}>;
