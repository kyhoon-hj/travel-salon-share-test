import type {RequestEventAction} from './businessRequestTypes';
import type {TravelLanguage} from './travelPreferences';

type W={current:string;proposed:string;waiting:string;counterpart:string;ask:string;approve:string;decline:string;withdraw:string;cancel:string;cancelPrompt:string;
  deadline:string;byOwner:string;byTraveler:string;bySystem:string;pastDeadline:string;venueClosed:string;activity:string;note:string;keepVisit:string;
  events:Record<RequestEventAction,string>};
export const lifecycleCopy:Record<TravelLanguage,W>={
  ko:{current:'확정 일정',proposed:'변경 제안 일정',waiting:'변경 응답 대기',counterpart:'변경 요청 도착',ask:'일정 변경 요청',approve:'변경 수락',decline:'변경 거절',withdraw:'변경 요청 철회',cancel:'예약 취소',cancelPrompt:'확정된 예약을 취소할까요?',
    deadline:'답변 기한',byOwner:'업주',byTraveler:'여행자',bySystem:'자동 처리',pastDeadline:'답변 기한이 지나 만료됐어요.',venueClosed:'장소가 비공개로 전환되어 요청이 종료됐어요.',activity:'요청 이력',note:'변경 또는 취소 이유 (선택)',keepVisit:'상대가 변경을 수락하기 전까지 기존 확정 일정으로 예약돼 있어요.',
    events:{created:'요청 접수',reply:'문의 답변',confirm:'예약 확정',offer:'대체 일정 제안',decline:'요청 거절',accept:'대체 일정 수락',cancel:'취소',expired:'미처리 요청 종료','request-change':'일정 변경 요청','approve-change':'일정 변경 확정','reject-change':'일정 변경 거절','withdraw-change':'변경 요청 철회','change-expired':'변경 요청 종료'}} ,
  en:{current:'Confirmed visit',proposed:'Requested change',waiting:'Waiting for change approval',counterpart:'Change requested',ask:'Request a schedule change',approve:'Approve change',decline:'Decline change',withdraw:'Withdraw change request',cancel:'Cancel booking',cancelPrompt:'Cancel this confirmed booking?',
    deadline:'Response deadline',byOwner:'Venue',byTraveler:'Traveler',bySystem:'Automatic',pastDeadline:'The response deadline has passed.',venueClosed:'The venue is no longer listed.',activity:'Request history',note:'Reason for change or cancellation (optional)',keepVisit:'The original confirmed time applies until the other party approves the change.',
    events:{created:'Request sent',reply:'Question answered',confirm:'Booking confirmed',offer:'New time proposed',decline:'Request declined',accept:'New time accepted',cancel:'Cancelled',expired:'Unanswered request closed','request-change':'Schedule change requested','approve-change':'Schedule changed','reject-change':'Change declined','withdraw-change':'Change withdrawn','change-expired':'Change request closed'}},
  ja:{current:'確定日時',proposed:'変更希望日時',waiting:'変更の回答待ち',counterpart:'変更リクエストあり',ask:'日程変更を依頼',approve:'変更を承認',decline:'変更をお断り',withdraw:'変更依頼を取り消す',cancel:'予約を取り消す',cancelPrompt:'確定した予約を取り消しますか？',
    deadline:'回答期限',byOwner:'施設',byTraveler:'旅行者',bySystem:'自動処理',pastDeadline:'回答期限を過ぎました。',venueClosed:'施設の掲載終了により受付を終了しました。',activity:'リクエスト履歴',note:'変更・取消理由（任意）',keepVisit:'相手が承認するまでは元の確定日時が有効です。',
    events:{created:'リクエスト送信',reply:'問い合わせに回答',confirm:'予約確定',offer:'別の日程を提案',decline:'リクエストをお断り',accept:'提案を承認',cancel:'取り消し',expired:'未回答リクエスト終了','request-change':'変更を依頼','approve-change':'日程変更確定','reject-change':'変更をお断り','withdraw-change':'変更依頼を取り消し','change-expired':'変更依頼終了'}},
  'zh-Hans':{current:'已确认的时间',proposed:'建议的新时间',waiting:'等待确认改期',counterpart:'收到改期申请',ask:'申请改期',approve:'同意改期',decline:'拒绝改期',withdraw:'撤回改期申请',cancel:'取消预订',cancelPrompt:'要取消已确认的预订吗？',
    deadline:'回复截止时间',byOwner:'商家',byTraveler:'旅行者',bySystem:'自动处理',pastDeadline:'已超过回复期限。',venueClosed:'该地点已下架，申请已关闭。',activity:'申请记录',note:'改期或取消原因（选填）',keepVisit:'对方同意改期之前，原预订时间继续有效。',
    events:{created:'已发送申请',reply:'已回复咨询',confirm:'已确认预订',offer:'建议其他时间',decline:'已拒绝申请',accept:'已接受建议时间',cancel:'已取消',expired:'未处理申请已关闭','request-change':'已申请改期','approve-change':'已确认改期','reject-change':'已拒绝改期','withdraw-change':'已撤回改期申请','change-expired':'改期申请已关闭'}},
  'zh-Hant':{current:'已確認的時間',proposed:'建議的新時間',waiting:'等待確認改期',counterpart:'收到改期申請',ask:'申請改期',approve:'同意改期',decline:'拒絕改期',withdraw:'撤回改期申請',cancel:'取消預訂',cancelPrompt:'要取消已確認的預訂嗎？',
    deadline:'回覆截止時間',byOwner:'商家',byTraveler:'旅客',bySystem:'自動處理',pastDeadline:'已超過回覆期限。',venueClosed:'地點已下架，申請已關閉。',activity:'申請紀錄',note:'改期或取消原因（選填）',keepVisit:'對方同意改期前，原預訂時間繼續有效。',
    events:{created:'已傳送申請',reply:'已回覆洽詢',confirm:'已確認預訂',offer:'建議其他時間',decline:'已拒絕申請',accept:'已接受建議時間',cancel:'已取消',expired:'未處理的申請已關閉','request-change':'已申請改期','approve-change':'已確認改期','reject-change':'已拒絕改期','withdraw-change':'已撤回改期申請','change-expired':'改期申請已關閉'}},
};
export const deadlineHint:Record<TravelLanguage,string>={
  ko:'보낸 뒤 24시간 안에 답변이 없으면 만료돼요. 방문 시간이 더 빠르면 그때 만료돼요.',
  en:'The request expires after 24 hours without a reply, or at the visit time if earlier.',
  ja:'24時間以内に回答がない場合、または先に来店日時を迎えた場合は期限切れになります。',
  'zh-Hans':'24 小时内未收到回复，或先到预约时间，申请将自动失效。',
  'zh-Hant':'24 小時內未收到回覆，或先到預約時間，申請會自動失效。'
};
