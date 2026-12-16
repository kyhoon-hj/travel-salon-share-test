import {ParkingSquare,Volume1} from 'lucide-react';
import type {TravelLanguage} from './travelPreferences';
import type {CafeVisitInfo} from './travelPlaces';

const labels={
  ko:{title:'방문 전 확인',parking:'주차 가능',noParking:'매장 주차 불가',quiet:'조용한 분위기',checked:'자료 확인일'},
  en:{title:'Before your visit',parking:'Parking available',noParking:'No on-site parking',quiet:'Quiet setting',checked:'Sources checked'},
  ja:{title:'来店前の確認',parking:'駐車可',noParking:'店舗駐車場なし',quiet:'静かな雰囲気',checked:'情報確認日'},
  'zh-Hans':{title:'到访前须知',parking:'可停车',noParking:'店内无停车位',quiet:'环境安静',checked:'资料查验日期'},
  'zh-Hant':{title:'到訪前須知',parking:'可停車',noParking:'店內無停車位',quiet:'環境安靜',checked:'資料查驗日期'},
} satisfies Record<TravelLanguage,unknown>;

export function CafeVisitDetails({info,language}:{info:CafeVisitInfo;language:TravelLanguage}) {
  const copy=labels[language];
  const {parking,quiet}=info;
  const rows=[
    parking&&{label:parking.available?copy.parking:copy.noParking,Icon:ParkingSquare,source:parking},
    quiet&&{label:copy.quiet,Icon:Volume1,source:quiet},
  ];
  return <section className="cafe-visit-details" aria-label={copy.title}>
    <h3>{copy.title}</h3>
    <dl>{rows.map(row=>row&&<div key={row.label}>
      <dt><row.Icon size={17} aria-hidden="true"/>{row.label}</dt>
      <dd>{row.source.note}<br/><a href={row.source.sourceUrl} target="_blank" rel="noreferrer">{row.source.sourceName}</a></dd>
    </div>)}</dl>
    <small>{copy.checked} <time dateTime={info.checkedOn}>{info.checkedOn}</time></small>
  </section>;
}
