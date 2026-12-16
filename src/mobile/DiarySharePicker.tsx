import type {ReactNode} from 'react';
import type {TravelLanguage} from './travelPreferences';

export const diaryShareCopy = {
  ko:{choose:'공개할 사진과 장소',hint:'고른 항목만 다른 여행자에게 보여요. 장소는 일기에 담긴 순서대로 코스에 표시돼요.',photo:'사진 공개',place:'지도 위치 공개',count:(p:number,l:number)=>`사진 ${p}장 · 지도 장소 ${l}곳`,textOnly:'제목과 본문만 공개돼요.',edit:'공개 항목 바꾸기',publish:'공개하기',save:'공개 설정 저장',cancel:'취소',makePrivate:'나만 보기로 전환',photoOnly:'여행 사진'},
  en:{choose:'Photos and places to share',hint:'Other travelers see the items you select. Places appear on the map in diary order.',photo:'Share photo',place:'Share map location',count:(p:number,l:number)=>`${p} photos · ${l} map stops`,textOnly:'Your title and text will be shared.',edit:'Edit shared items',publish:'Publish',save:'Save sharing settings',cancel:'Cancel',makePrivate:'Make private',photoOnly:'Travel photo'},
  ja:{choose:'公開する写真と場所',hint:'選んだ項目がほかの旅行者に表示されます。場所は日記の順に地図に表示されます。',photo:'写真を公開',place:'地図上の場所を公開',count:(p:number,l:number)=>`写真 ${p}枚 · 場所 ${l}か所`,textOnly:'タイトルと本文を公開します。',edit:'公開項目を変更',publish:'公開する',save:'公開設定を保存',cancel:'キャンセル',makePrivate:'非公開にする',photoOnly:'旅の写真'},
  'zh-Hans':{choose:'选择要公开的照片和地点',hint:'其他旅行者可看到所选内容。地点按日记中的顺序显示在地图上。',photo:'公开照片',place:'公开地图位置',count:(p:number,l:number)=>`${p} 张照片 · ${l} 处地图站点`,textOnly:'将公开标题和正文。',edit:'修改公开内容',publish:'发布',save:'保存公开设置',cancel:'取消',makePrivate:'设为私密',photoOnly:'旅行照片'},
  'zh-Hant':{choose:'選擇要公開的照片和地點',hint:'其他旅客可看到所選內容。地點依日記中的順序顯示於地圖。',photo:'公開照片',place:'公開地圖位置',count:(p:number,l:number)=>`${p} 張照片 · ${l} 個地圖站點`,textOnly:'將公開標題與內文。',edit:'修改公開內容',publish:'發布',save:'儲存公開設定',cancel:'取消',makePrivate:'設為私人',photoOnly:'旅行照片'},
};

type ChoiceKey = string|number;
export type DiaryShareChoices<K extends ChoiceKey> = {photos:K[];places:K[]};
type Item<K extends ChoiceKey> = {key:K;title:string;photo?:ReactNode;place:boolean};

export function DiarySharePicker<K extends ChoiceKey>({items,value,onChange,language,disabled}: {
  items:Item<K>[];value:DiaryShareChoices<K>;onChange:(value:DiaryShareChoices<K>)=>void;language:TravelLanguage;disabled?:boolean;
}) {
  const copy=diaryShareCopy[language];
  function toggle(group:keyof DiaryShareChoices<K>, key:K, checked:boolean) {
    onChange({...value,[group]:checked?[...value[group],key]:value[group].filter(item=>item!==key)});
  }
  return <fieldset className="diary-share-picker" disabled={disabled}>
    <legend>{copy.choose}</legend>
    <p>{copy.hint}</p>
    <ul>{items.map(item=><li key={item.key}>
      {item.photo&&<div className="diary-share-thumb">{item.photo}</div>}
      <div><strong>{item.title}</strong><div className="diary-share-checks">
        {item.photo&&<label><input type="checkbox" checked={value.photos.includes(item.key)} onChange={event=>toggle('photos',item.key,event.target.checked)}/>{copy.photo}</label>}
        {item.place&&<label><input type="checkbox" checked={value.places.includes(item.key)} onChange={event=>toggle('places',item.key,event.target.checked)}/>{copy.place}</label>}
      </div></div>
    </li>)}</ul>
    <p role="status">{value.photos.length||value.places.length?copy.count(value.photos.length,value.places.length):copy.textOnly}</p>
  </fieldset>;
}
