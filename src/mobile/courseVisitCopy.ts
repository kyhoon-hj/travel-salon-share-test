import type {TravelLanguage} from './travelPreferences';

export const courseVisitCopy={
  ko:{
    weekend:'이번 주말 따라갈 코스',country:'코스 여행지',all:'모든 나라',empty:'이 여행지에 공개된 코스가 아직 없어요.',
    later:'저장한 여행 코스에 추가했어요.',recent:'최근 방문 후기',
    visit:'다녀왔어요',visits:'방문 후기',none:'첫 방문 후기를 남겨 보세요.',date:'방문한 날짜',tip:'다음 여행자에게 남길 한 줄',example:'예: 토요일 오후에 주차 대기가 있었어요.',
    public:'방문 날짜와 한 줄 후기가 공개돼요.',post:'후기 공개하기',cancel:'취소',mine:'내 후기',duplicate:'이 날짜에 남긴 후기가 있어요. 내 후기에서 내용을 수정할 수 있어요.',
    invalid:'오늘 또는 이전 날짜를 선택해 주세요.',error:'방문 후기를 저장하지 못했어요. 다시 시도해 주세요.',remove:'후기 삭제',confirm:'삭제하기',
    essentials:'여행지에서 필요한 정보',settings:'언어·여행지 설정',nearby:'날씨·교통·행사',
  },
  en:{
    weekend:'Trips to try this weekend',country:'Trip destination',all:'All countries',empty:'There are no public routes for this destination yet.',
    later:'Added to your saved trips.',recent:'Latest visit report',
    visit:'I went on this trip',visits:'Visit reports',none:'Be the first to leave a visit report.',date:'Date of your visit',tip:'A tip for the next traveler',example:'Example: There was a wait for parking on Saturday afternoon.',
    public:'The visit date and your tip will be public.',post:'Publish visit report',cancel:'Cancel',mine:'My report',duplicate:'You already left a report for this day. You can edit it in My report.',
    invalid:'Choose today or an earlier date.',error:'Could not save your visit report. Try again.',remove:'Delete report',confirm:'Confirm deletion',
    essentials:'Travel essentials',settings:'Language and destination',nearby:'Weather, transit and events',
  },
  ja:{
    weekend:'週末に巡りたい旅のルート',country:'ルートの旅行先',all:'すべての国・地域',empty:'この旅行先には公開ルートがまだありません。',
    later:'保存した旅行ルートに追加しました。',recent:'最新の訪問レポート',
    visit:'行ってきました',visits:'訪問レポート',none:'最初の訪問レポートを投稿しましょう。',date:'訪問日',tip:'次の旅行者へのひとこと',example:'例：土曜の午後は駐車場の空き待ちがありました。',
    public:'訪問日とひとことが公開されます。',post:'レポートを公開',cancel:'キャンセル',mine:'自分のレポート',duplicate:'この日のレポートは投稿済みです。自分のレポートから編集できます。',
    invalid:'今日またはそれ以前の日付を選んでください。',error:'レポートを保存できませんでした。もう一度お試しください。',remove:'レポートを削除',confirm:'削除を確定',
    essentials:'旅先で役立つ情報',settings:'言語・旅行先の設定',nearby:'天気・交通・イベント',
  },
  'zh-Hans':{
    weekend:'周末可以跟着走的路线',country:'路线目的地',all:'所有国家和地区',empty:'此目的地还没有公开路线。',
    later:'已添加到收藏的旅行路线。',recent:'最新到访心得',
    visit:'我去过了',visits:'到访心得',none:'写下第一条到访心得吧。',date:'到访日期',tip:'留给下一位旅客的建议',example:'例如：周六下午停车需要排队。',
    public:'到访日期和建议将公开显示。',post:'发布心得',cancel:'取消',mine:'我的心得',duplicate:'你已分享当天的到访心得。可在我的心得中编辑。',
    invalid:'请选择今天或更早的日期。',error:'无法保存到访心得，请重试。',remove:'删除心得',confirm:'确认删除',
    essentials:'旅行实用信息',settings:'语言和目的地',nearby:'天气、交通和活动',
  },
  'zh-Hant':{
    weekend:'週末可以跟著走的路線',country:'路線目的地',all:'所有國家和地區',empty:'此目的地還沒有公開路線。',
    later:'已加入收藏的旅行路線。',recent:'最新到訪心得',
    visit:'我去過了',visits:'到訪心得',none:'寫下第一則到訪心得吧。',date:'到訪日期',tip:'留給下一位旅客的建議',example:'例如：星期六下午停車需要排隊。',
    public:'到訪日期和建議會公開顯示。',post:'發布心得',cancel:'取消',mine:'我的心得',duplicate:'你已分享當天的到訪心得。可在我的心得中編輯。',
    invalid:'請選擇今天或更早的日期。',error:'無法儲存到訪心得，請重試。',remove:'刪除心得',confirm:'確認刪除',
    essentials:'旅行實用資訊',settings:'語言和目的地',nearby:'天氣、交通與活動',
  },
} satisfies Record<TravelLanguage,Record<string,string>>;

export const visitEditCopy = {
  ko:{edit:'후기 수정',save:'수정 저장'},
  en:{edit:'Edit report',save:'Save changes'},
  ja:{edit:'レポートを編集',save:'変更を保存'},
  'zh-Hans':{edit:'编辑心得',save:'保存修改'},
  'zh-Hant':{edit:'編輯心得',save:'儲存修改'},
} satisfies Record<TravelLanguage,Record<string,string>>;

export const visitListCopy = {
  ko:{recent:'최근 후기',mine:'내 후기',empty:'이 코스에 남긴 후기가 없어요.',more:'후기 더 보기'},
  en:{recent:'Recent reports',mine:'My reports',empty:'You haven’t left a report for this route.',more:'More reports'},
  ja:{recent:'最近のレポート',mine:'自分のレポート',empty:'このルートのレポートはまだありません。',more:'さらに表示'},
  'zh-Hans':{recent:'近期心得',mine:'我的心得',empty:'你还没有分享这条路线的心得。',more:'查看更多心得'},
  'zh-Hant':{recent:'近期心得',mine:'我的心得',empty:'你還沒有分享這條路線的心得。',more:'查看更多心得'},
} satisfies Record<TravelLanguage,Record<string,string>>;

export function courseDayLabel(day:string,language:TravelLanguage) {
  return new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(`${day}T00:00:00Z`));
}
