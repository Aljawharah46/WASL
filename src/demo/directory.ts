/**
 * Demo URL directory: every recording entry point, by audience. Used by the /demo landing page
 * (and to print the full list for the presenters). Role keys only — never user ids.
 */
import type { DemoRole } from './demoMode';

export interface DemoLink { ar: string; en: string; path: string; role?: DemoRole; extra?: string; hash?: string }
export interface DemoGroup { id: string; ar: string; en: string; role?: DemoRole; links: DemoLink[] }

export function demoHref(l: DemoLink, lang: 'ar' | 'en' = 'ar') {
  const q = new URLSearchParams({ demo: '1' });
  if (l.role) q.set('role', l.role);
  q.set('lang', lang);
  if (l.extra) for (const [k, v] of new URLSearchParams(l.extra)) q.set(k, v);
  return `${l.path}?${q}${l.hash ? `#${l.hash}` : ''}`;
}

const C = 'customer', P = 'provider', I = 'intermediary', HP = 'hospital-provider', G = 'government', R = 'regulator', O = 'operations';

export const DEMO_DIRECTORY: DemoGroup[] = [
  { id: 'general', ar: 'عام', en: 'General', links: [
    { ar: 'الصفحة الرئيسية', en: 'Homepage', path: '/' },
    { ar: 'صفحة العرض التجريبي', en: 'Demo landing', path: '/demo' },
  ] },
  { id: 'customer', ar: 'الأفراد — نورة القحطاني', en: 'Individuals — Noura', role: C, links: [
    { ar: 'الرئيسية', en: 'Overview', path: '/app', role: C },
    { ar: 'المساعد النصي', en: 'Text assistant', path: '/app/assistant', role: C },
    { ar: 'المساعد النصي — محادثة مُعدّة للتسجيل', en: 'Text assistant — scripted for recording', path: '/app/assistant', role: C, extra: 'script=1' },
    { ar: 'المساعد الصوتي', en: 'Voice assistant', path: '/app/voice', role: C },
    { ar: 'المساعد الصوتي — محادثة مُعدّة للتسجيل', en: 'Voice assistant — scripted for recording', path: '/app/voice', role: C, extra: 'script=1' },
    { ar: 'مراجعة الملخص واعتماده', en: 'Summary review & approval', path: '/app/review', role: C, extra: 'script=1' },
    { ar: 'حالاتي', en: 'My cases', path: '/app/cases', role: C },
    { ar: 'الحالات السابقة', en: 'Previous cases', path: '/app/cases/previous', role: C },
    { ar: 'جواز الحالة WSL-24817', en: 'Case Passport WSL-24817', path: '/app/cases/WSL-24817', role: C },
    { ar: 'جواز الحالة — السجل الكامل', en: 'Case Passport — full history', path: '/app/cases/WSL-24817', role: C, extra: 'history=1&collab=1' },
    { ar: 'الإشعارات', en: 'Notifications', path: '/app/notifications', role: C },
  ] },
  { id: 'provider', ar: 'مقدم الخدمة — سحاب للاتصالات', en: 'Provider — Sahab Telecom', role: P, links: [
    { ar: 'صندوق الحالات (نظرة عامة)', en: 'Case inbox (overview)', path: '/org', role: P },
    { ar: 'الحالات الجديدة', en: 'New cases', path: '/org', role: P, extra: 'tab=new' },
    { ar: 'الحالات المتجاوزة للمهلة', en: 'Overdue cases', path: '/org', role: P, extra: 'tab=overdue' },
    { ar: 'تفاصيل WSL-24817', en: 'WSL-24817 details', path: '/org/cases/WSL-24817', role: P },
    { ar: 'WSL-24817 — التعاون (مالك واحد)', en: 'WSL-24817 — collaboration (single owner)', path: '/org/cases/WSL-24817', role: P, extra: 'tab=collab' },
    { ar: 'WSL-24817 — السجل', en: 'WSL-24817 — history', path: '/org/cases/WSL-24817', role: P, extra: 'tab=history' },
    { ar: 'مهام التعاون', en: 'Collaboration tasks', path: '/org/tasks', role: P },
    { ar: 'مهام التعاون الصادرة', en: 'Outgoing collaboration tasks', path: '/org/tasks', role: P, extra: 'tab=outgoing' },
    { ar: 'الإشعارات', en: 'Notifications', path: '/org/notifications', role: P },
    { ar: 'إعادة الإسناد — حالات قيد المراجعة', en: 'Reassignment — cases under review', path: '/org', role: P, extra: 'review=1' },
    { ar: 'إعادة الإسناد — طلب معلّق WSL-30302', en: 'Reassignment — pending request WSL-30302', path: '/org/cases/WSL-30302', role: P },
    { ar: 'نموذج طلب إعادة إسناد', en: 'Reassignment request form', path: '/org/cases/WSL-30552', role: P, extra: 'action=scope' },
    { ar: 'الحوادث المشتركة — WSL-30552 (INC-1093)', en: 'Shared incident — WSL-30552 (INC-1093)', path: '/org/cases/WSL-30552', role: P },
    { ar: 'الرصد الاستباقي (معاينة الاشتراك)', en: 'Intelligence (subscription preview)', path: '/org/intelligence', role: P },
  ] },
  { id: 'hospital-provider', ar: 'مزود الجهة الحكومية — شبكة الأفق', en: 'Institutional provider — Ofuq Network', role: HP, links: [
    { ar: 'الرصد الاستباقي (اشتراك مفعّل)', en: 'Intelligence (active subscription)', path: '/org/intelligence', role: HP },
    { ar: 'الرصد — توقعات الطقس', en: 'Intelligence — weather forecasts', path: '/org/intelligence', role: HP, extra: 'tab=weather' },
    { ar: 'طلبات التحقق الوقائي (التنسيق)', en: 'Preventive requests (coordination)', path: '/org/intelligence', role: HP, hash: 'coordination' },
    { ar: 'صندوق الحالات', en: 'Case inbox', path: '/org', role: HP },
  ] },
  { id: 'intermediary', ar: 'منصة الوساطة — رابط', en: 'Intermediary — Rabet', role: I, links: [
    { ar: 'صندوق الحالات (نظرة عامة)', en: 'Case inbox (overview)', path: '/org', role: I },
    { ar: 'WSL-24817 — التعاون مع سحاب', en: 'WSL-24817 — collaboration with Sahab', path: '/org/cases/WSL-24817', role: I, extra: 'tab=collab' },
    { ar: 'تفاصيل WSL-30215', en: 'WSL-30215 details', path: '/org/cases/WSL-30215', role: I },
    { ar: 'مهام التعاون الواردة', en: 'Incoming collaboration tasks', path: '/org/tasks', role: I },
    { ar: 'الإشعارات', en: 'Notifications', path: '/org/notifications', role: I },
    { ar: 'نموذج طلب إعادة إسناد', en: 'Reassignment request form', path: '/org/cases/WSL-30215', role: I, extra: 'action=scope' },
    { ar: 'الرصد الاستباقي (معاينة الاشتراك)', en: 'Intelligence (subscription preview)', path: '/org/intelligence', role: I },
  ] },
  { id: 'government', ar: 'المنشآت والجهات الحكومية — المستشفى', en: 'Enterprise & government — hospital', role: G, links: [
    { ar: 'الرئيسية', en: 'Overview', path: '/government', role: G },
    { ar: 'المواقع', en: 'Sites', path: '/government/sites', role: G },
    { ar: 'الحالات', en: 'Cases', path: '/government/cases', role: G },
    { ar: 'جواز حالة مؤسسية WSL-G-3047', en: 'Institutional Case Passport WSL-G-3047', path: '/government/cases/WSL-G-3047', role: G },
    { ar: 'بلاغ جديد', en: 'New report', path: '/government/new', role: G },
    { ar: 'مقارنة المزودين', en: 'Provider comparison', path: '/government/providers', role: G },
    { ar: 'التقارير', en: 'Reports', path: '/government/reports', role: G },
    { ar: 'الإشعارات', en: 'Notifications', path: '/government/notifications', role: G },
    { ar: 'الرصد الاستباقي', en: 'Intelligence', path: '/government/intelligence', role: G },
    { ar: 'الرصد — محاكاة الطقس الشديد', en: 'Intelligence — severe-weather simulation', path: '/government/intelligence', role: G, extra: 'weather=sim', hash: 'weather' },
    { ar: 'الرصد — الطقس المباشر', en: 'Intelligence — live weather', path: '/government/intelligence', role: G, extra: 'weather=live', hash: 'weather' },
    { ar: 'الأثر الاقتصادي التفصيلي', en: 'Detailed economic impact', path: '/government/intelligence', role: G, hash: 'economics' },
    { ar: 'مركز البيانات (اختيار موقع)', en: 'Data centre (site selected)', path: '/government/intelligence', role: G, extra: 'site=site-dc', hash: 'site-detail' },
    { ar: 'طلبات التحقق الوقائي (التنسيق)', en: 'Preventive requests (coordination)', path: '/government/intelligence', role: G, hash: 'coordination' },
    { ar: 'نموذج طلب تحقق وقائي', en: 'Preventive request form', path: '/government/intelligence', role: G, extra: 'ask=1' },
    { ar: 'الاشتراك — معاينة (الباقة الأساسية)', en: 'Subscription — preview (Core plan)', path: '/government/intelligence', role: G, extra: 'plan=core' },
    { ar: 'الاشتراك — مفعّل (وصل إنتليجنس)', en: 'Subscription — active (WASL Intelligence)', path: '/government/intelligence', role: G, extra: 'plan=intelligence', hash: 'subscription' },
  ] },
  { id: 'regulator', ar: 'الجهة التنظيمية', en: 'Regulator', role: R, links: [
    { ar: 'النظرة العامة', en: 'Overview', path: '/regulator', role: R },
    { ar: 'الخريطة', en: 'Map', path: '/regulator/map', role: R },
    { ar: 'التنبيهات', en: 'Alerts', path: '/regulator/alerts', role: R },
    { ar: 'الترتيب', en: 'Ranking', path: '/regulator/ranking', role: R },
    { ar: 'التقارير', en: 'Reports', path: '/regulator/reports', role: R },
    { ar: 'المراجعة والتصعيد', en: 'Review & escalation', path: '/regulator/review', role: R },
    { ar: 'مراجعة تصعيد WSL-29655', en: 'Escalation review WSL-29655', path: '/regulator/review', role: R, extra: 'open=WSL-29655' },
    { ar: 'الحوادث المشتركة', en: 'Shared incidents', path: '/regulator/shared', role: R },
    { ar: 'الرصد الاستباقي', en: 'Intelligence', path: '/regulator/intelligence', role: R },
    { ar: 'الحالات', en: 'Cases', path: '/regulator/cases', role: R },
    { ar: 'جواز الحالة WSL-24817 — السجل', en: 'Case WSL-24817 — history', path: '/regulator/cases/WSL-24817', role: R, extra: 'tab=history' },
  ] },
  { id: 'operations', ar: 'عمليات وصل', en: 'WASL operations', role: O, links: [
    { ar: 'النظرة العامة', en: 'Overview', path: '/regulator', role: O },
    { ar: 'الخريطة', en: 'Map', path: '/regulator/map', role: O },
    { ar: 'التنبيهات', en: 'Alerts', path: '/regulator/alerts', role: O },
    { ar: 'الترتيب', en: 'Ranking', path: '/regulator/ranking', role: O },
    { ar: 'التقارير', en: 'Reports', path: '/regulator/reports', role: O },
    { ar: 'مراجعة الاختصاص', en: 'Routing review', path: '/regulator/review', role: O },
    { ar: 'مراجعة طلب إعادة الإسناد WSL-30302', en: 'Reassignment review WSL-30302', path: '/regulator/review', role: O, extra: 'open=WSL-30302' },
    { ar: 'الحوادث المشتركة', en: 'Shared incidents', path: '/regulator/shared', role: O },
    { ar: 'رصد الحوادث', en: 'Incident monitoring', path: '/regulator/incidents', role: O },
    { ar: 'الرصد الاستباقي', en: 'Intelligence', path: '/regulator/intelligence', role: O },
  ] },
];
