import type {BusinessKind} from './businessTypes';
import type {ContentLanguage} from './contentTranslation';

export const REQUEST_MODES=['off','ask','book'] as const;
export type RequestMode=typeof REQUEST_MODES[number];
export type RequestKind='question'|'booking';
export type RequestStatus='pending'|'answered'|'offered'|'confirmed'|'declined'|'cancelled'|'expired';
export const REQUEST_ACTIONS=['reply','confirm','offer','decline','accept','cancel','request-change','approve-change','reject-change','withdraw-change'] as const;
export type RequestAction=typeof REQUEST_ACTIONS[number];
export type RequestSide='owner'|'traveler';
export type RequestEventAction=RequestAction|'created'|'expired'|'change-expired';
export type ExpiryReason='deadline'|'venueClosed';
export type VisitRequest={arrival:string;departure?:string;party:number;option?:string};
export type ScheduleChange={by:RequestSide;visit:VisitRequest};
export type RequestEvent={revision:number;by:RequestSide|'system';action:RequestEventAction;at:string;visit?:VisitRequest;note?:string;reason?:ExpiryReason};
export type BookingNotification={id:number;requestId:string;revision:number;role:RequestSide;action:RequestEventAction;createdAt:string;
  readAt:string|null;businessName:string;kind:RequestKind};
export type BookingNotificationsPage={notifications:BookingNotification[];unread:number;nextBefore:number|null};
export type BusinessRequest = {
  id:string;businessId:string;businessName:string;businessKind:BusinessKind;timezone:string;
  kind:RequestKind;status:RequestStatus;sourceLanguage?:ContentLanguage;message:string;reply:string;
  visit:VisitRequest|null;offer:VisitRequest|null;reference:string|null;revision:number;createdAt:string;updatedAt:string;
  confirmedVisit:VisitRequest|null;confirmedStartsAt:string|null;change:ScheduleChange|null;expiresAt:string|null;expiryReason:ExpiryReason|null;history?:RequestEvent[];
};
export const canBookBusiness=(kind:BusinessKind)=>kind!=='상점';
