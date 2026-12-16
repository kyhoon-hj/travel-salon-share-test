import {lazy,Suspense} from 'react';
import { TossAccountBoundary } from './mobile/TossAccount';
import MobileApp from './mobile/MobileApp';
const Operations=lazy(()=>import('./mobile/Operations'));
const Admin=lazy(()=>import('./mobile/ModerationAdmin'));
const BusinessAdmin=lazy(()=>import('./mobile/BusinessAdmin'));
export default function App(){const path=window.location.pathname;return /^\/admin\/?$/.test(path)?<Suspense fallback={<p>운영 관리 화면을 여는 중…</p>}><Operations/></Suspense>:path==='/admin/businesses'?<Suspense fallback={<p>매장 검토 화면을 여는 중…</p>}><BusinessAdmin/></Suspense>:path==='/admin/moderation'?<Suspense fallback={<p>관리 화면을 여는 중…</p>}><Admin/></Suspense>:<TossAccountBoundary>{space=><MobileApp photoSpace={space}/>}</TossAccountBoundary>}
