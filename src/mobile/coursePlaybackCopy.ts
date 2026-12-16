import type {TravelLanguage} from './travelPreferences';

export const coursePlaybackCopy={
  ko:{heading:'여행 타임라인',saved:'저장한 여행 코스',diary:'여행 일기',expand:'타임라인 패널 펼치기',collapse:'타임라인 패널 접기',close:'타임라인 닫기',
    stops:(n:string)=>`방문 장소 ${n}곳`,empty:'지도에 표시할 방문 장소가 없어요.',same:'같은 위치',previous:'이전 장소',next:'다음 장소',directions:'이곳으로 길찾기',
    position:'타임라인 재생 위치',play:'재생',pause:'멈춤',reset:'타임라인 처음으로',speed:'타임라인 재생 속도',speeds:['느리게','보통','빠르게','아주 빠르게'],
    follow:'따라가기',overview:'전체 경로 보기',hint:'재생 중에도 지도를 자유롭게 움직여요',unfollow:'지도를 만지면 따라가기가 풀려요',distance:'일기에 담은 순서 · 지점 간 직선거리',missing:(n:string)=>`위치 없는 기록 ${n}개는 선에서 제외해요.`,credit:'해안선'},
  en:{heading:'Travel timeline',saved:'Saved trip',diary:'Travel diary',expand:'Expand timeline',collapse:'Collapse timeline',close:'Close timeline',
    stops:(n:string)=>`${n} ${n==='1'?'stop':'stops'}`,empty:'There are no stops to show on the map.',same:'Same location',previous:'Previous stop',next:'Next stop',directions:'Directions to this stop',
    position:'Playback position',play:'Play',pause:'Pause',reset:'Back to start',speed:'Playback speed',speeds:['Slow','Normal','Fast','Very fast'],
    follow:'Follow on map',overview:'Show full route',hint:'You can move the map during playback',unfollow:'Moving the map turns off follow mode',distance:'Diary order · Straight-line distances between stops',missing:(n:string)=>`Entries without a location were skipped (${n}).`,credit:'Coastline'},
  ja:{heading:'旅のタイムライン',saved:'保存した旅行ルート',diary:'旅日記',expand:'タイムラインを展開',collapse:'タイムラインを折りたたむ',close:'タイムラインを閉じる',
    stops:(n:string)=>`訪問先 ${n}か所`,empty:'地図に表示できる訪問先がありません。',same:'同じ場所',previous:'前の場所',next:'次の場所',directions:'ここへの経路',
    position:'再生位置',play:'再生',pause:'一時停止',reset:'最初に戻る',speed:'再生速度',speeds:['ゆっくり','標準','速い','とても速い'],
    follow:'地図で追う',overview:'ルート全体を見る',hint:'再生中も地図を動かせます',unfollow:'地図を動かすと追従を解除します',distance:'日記の順番・地点間の直線距離',missing:(n:string)=>`位置のない記録${n}件は省略しました。`,credit:'海岸線'},
  'zh-Hans':{heading:'旅行时间轴',saved:'收藏的路线',diary:'旅行日记',expand:'展开时间轴',collapse:'收起时间轴',close:'关闭时间轴',
    stops:(n:string)=>`${n} 个到访地点`,empty:'没有可在地图上显示的地点。',same:'同一地点',previous:'上一站',next:'下一站',directions:'前往此处的路线',
    position:'播放进度',play:'播放',pause:'暂停',reset:'回到起点',speed:'播放速度',speeds:['慢速','正常','快速','很快'],
    follow:'地图跟随',overview:'查看完整路线',hint:'播放时也可以移动地图',unfollow:'移动地图会关闭跟随',distance:'按日记顺序 · 站点间的直线距离',missing:(n:string)=>`已跳过 ${n} 条没有位置的记录。`,credit:'海岸线'},
  'zh-Hant':{heading:'旅行時間軸',saved:'收藏的路線',diary:'旅行日記',expand:'展開時間軸',collapse:'收合時間軸',close:'關閉時間軸',
    stops:(n:string)=>`${n} 個造訪地點`,empty:'沒有可在地圖上顯示的地點。',same:'同一地點',previous:'上一站',next:'下一站',directions:'前往此處的路線',
    position:'播放進度',play:'播放',pause:'暫停',reset:'回到起點',speed:'播放速度',speeds:['慢速','正常','快速','很快'],
    follow:'地圖跟隨',overview:'查看完整路線',hint:'播放時也可以移動地圖',unfollow:'移動地圖會關閉跟隨',distance:'依日記順序 · 站點間的直線距離',missing:(n:string)=>`已略過 ${n} 筆沒有位置的記錄。`,credit:'海岸線'},
} satisfies Record<TravelLanguage,unknown>;

export const courseNearbyCopy={
  ko:{open:'이 장소 날씨·교통',back:'코스로 돌아가기',info:'장소 안내'},
  en:{open:'Weather and transit here',back:'Back to the route',info:'Place info'},
  ja:{open:'この場所の天気・交通',back:'ルートに戻る',info:'場所の案内'},
  'zh-Hans':{open:'此处的天气与交通',back:'返回路线',info:'地点信息'},
  'zh-Hant':{open:'此處的天氣與交通',back:'返回路線',info:'地點資訊'},
} satisfies Record<TravelLanguage,Record<string,string>>;
