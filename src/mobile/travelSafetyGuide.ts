// Summaries of public guidance. Facility availability and opening hours can change.
const emergencyNumbers:Readonly<Record<string, { police:string; medical:string; source:string }>>={
  일본:{police:'110',medical:'119',source:'JNTO'},
  중화민국:{police:'110',medical:'119',source:'Taiwan Tourism Administration'},
  미국:{police:'911',medical:'911',source:'911.gov'},
  프랑스:{police:'17',medical:'15',source:'Service Public'},
};

export function emergencyDirectoryEntry(country:string){
  return Object.hasOwn(emergencyNumbers,country)?emergencyNumbers[country]:undefined;
}

export const travelSafetyGuide={
  ko:{browse:'등록된 시설 찾기',more:'여행 안전 안내',local:'현지 긴급전화',police:'경찰',medical:'구급',policeSteps:'신고할 때 현재 위치와 무슨 일이 있었는지 먼저 알려 주세요.',medicalSteps:'구급 요청 시 주소나 주변 건물, 환자 상태를 알려 주세요. 상담원의 안내에 따라 주세요.',passportTitle:'해외에서 여권을 잃어버렸다면',passportSteps:['현지 경찰에 신고하고 분실 확인서를 받아 두세요.','관할 대한민국 공관에 연락해 재발급 방법을 확인하세요. 여권 사진과 필요한 서류는 방문 전에 확인하세요.'],passportOffice:'앱에서 여권민원실 찾기',consular:'24시간 상담 · 해외 긴급상황 통역 지원',passportSource:'출처 · 외교부 해외안전여행',medicalSource:'출처 · 소방청'},
  en:{browse:'Find listed facilities',more:'Travel safety guide',local:'Local emergency numbers',police:'Police',medical:'Ambulance',policeSteps:'Give your location and describe what happened when reporting an incident.',medicalSteps:'Give the address or a nearby landmark and describe the patient’s condition. Follow the dispatcher’s instructions.',passportTitle:'Lost a South Korean passport abroad?',passportSteps:['Report the loss to local police and keep the report.','Contact the South Korean mission responsible for the area. Ask what photo and documents to bring.'],passportOffice:'Find passport offices in the app',consular:'24-hour advice and emergency interpretation abroad',passportSource:'Source · Ministry of Foreign Affairs, South Korea',medicalSource:'Source · National Fire Agency, South Korea'},
  ja:{browse:'登録施設を探す',more:'旅行安全ガイド',local:'現地の緊急電話',police:'警察',medical:'救急車',policeSteps:'通報の際は現在地と何が起きたかを伝えてください。',medicalSteps:'住所や近くの目印、患者の状態を伝え、係員の指示に従ってください。',passportTitle:'海外で韓国の旅券を紛失したら',passportSteps:['現地の警察に届け出て、紛失証明書を受け取ってください。','管轄の韓国在外公館に連絡し、再発行に必要な写真と書類を確認してください。'],passportOffice:'アプリで旅券窓口を探す',consular:'24時間相談・海外での緊急通訳支援',passportSource:'出典 · 韓国外交部',medicalSource:'出典 · 韓国消防庁'},
  'zh-Hans':{browse:'查找已收录地点',more:'旅行安全指南',local:'当地紧急电话',police:'报警',medical:'急救',policeSteps:'报警时请说明目前的位置和发生的情况。',medicalSteps:'请告知地址或附近地标和患者状况，依照接线员指示行动。',passportTitle:'在境外遗失韩国护照',passportSteps:['向当地警方报失并保留报案证明。','联系主管辖区的韩国驻外机构，确认补发所需的照片和文件。'],passportOffice:'在应用内查找韩国护照受理点',consular:'24 小时咨询及境外紧急口译协助',passportSource:'来源 · 韩国外交部',medicalSource:'来源 · 韩国消防厅'},
  'zh-Hant':{browse:'查找已收錄地點',more:'旅行安全指南',local:'當地緊急電話',police:'報警',medical:'急救',policeSteps:'報警時請說明目前的位置和發生的情況。',medicalSteps:'請告知地址或附近地標和患者狀況，並遵循接線員指示。',passportTitle:'在境外遺失韓國護照',passportSteps:['向當地警方報失並保留報案證明。','聯絡主管轄區的韓國駐外機構，確認補發所需的照片和文件。'],passportOffice:'在應用程式內查找韓國護照受理點',consular:'24 小時諮詢及境外緊急口譯協助',passportSource:'來源 · 韓國外交部',medicalSource:'來源 · 韓國消防廳'},
} as const;
