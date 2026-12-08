/**
 * WASL Intelligence — INSTITUTIONAL OPERATIONAL RISK (one assessment per institutional site).
 *
 * Combines, as transparent rule points:
 *   criticality        site tier (synthetic profile) and the institution's critical-service flag
 *   exposure           single fiber entry, aerial route, many street cabinets (synthetic profile)
 *   backup readiness   backup link present? different provider? automatic failover? tested recently?
 *                      currently broken? backup power (services from the demo data + synthetic profile)
 *   provider history   on-time rate against the contract SLA and repeat disruptions (demo cases)
 *   contract           does the provider's slow-case resolution time exceed the contract SLA?
 *   existing risks     escalation / SLA / weather forecasts that already touch this site
 *   current state      an open (DETECTED) disruption at the site — reported, never forecast
 */
import type { AppState, CaseRecord, GovEntity, GovSite, L } from '../../types';
import { SITE_PROFILES, SITE_ROLE_LABEL, type SiteProfile } from '../../data/intelligence/siteProfiles';
import { stageBaseline } from './sla';
import { LEVEL_RANK, levelFor, round1 } from './stats';
import type { DataSource, RiskAssessment, RiskFactor } from './types';
import { LEVEL_NAME } from './levels';

const HOUR = 3_600_000, DAY = 24 * HOUR;
export const INSTITUTIONAL_THRESHOLDS = { watch: 3, elevated: 6, high: 9 } as const;
export const INSTITUTIONAL_MAX_POINTS = 21;
export const HORIZON_H = 72;
export const HISTORY_DAYS = 90;

export type BackupReadiness = 'ready' | 'partial' | 'none';

const isOpen = (c: CaseRecord) => c.status !== 'resolved';

/** Backup readiness of a site, from its services, open cases and the synthetic profile. */
export function backupReadiness(s: AppState, site: GovSite, p: SiteProfile) {
  const backup = site.services.find((v) => v.kind === 'backup');
  const primary = site.services.find((v) => v.kind === 'fiber');
  // broken: the backup service itself is fully down, or an open case at the site reports the backup is not working
  const broken = !!backup && s.cases.some((c) => isOpen(c) && c.gov?.siteId === site.id
    && ((c.gov.serviceId === backup.id && c.gov.outage === 'full') || c.gov.backup === 'no'));
  const diverse = !!backup && !!primary && backup.providerId !== primary.providerId;
  const tested = p.backupTestedDaysAgo !== null && p.backupTestedDaysAgo <= 90;
  const state: BackupReadiness = !backup || broken ? 'none' : p.autoFailover && tested && diverse ? 'ready' : 'partial';
  return { state, backup, primary, broken, diverse, tested };
}

/** Provider performance for one institution: resolved cases in the last 90 days vs the contract SLA. */
export function providerHistory(s: AppState, entity: GovEntity, providerId: string, now: number) {
  const contract = entity.contracts.find((c) => c.providerId === providerId);
  const done = s.cases.filter((c) => c.gov?.entityId === entity.id && c.summary.providerId === providerId && c.resolution
    && now - new Date(c.createdAt).getTime() <= HISTORY_DAYS * DAY);
  const onTime = done.filter((c) => (new Date(c.resolution!.at).getTime() - new Date(c.createdAt).getTime()) / HOUR <= (contract?.slaHours ?? c.gov!.slaHours));
  const b = stageBaseline(s, providerId, { institutional: true, priority: 'critical' });
  return {
    contract, resolved: done.length, onTimeRate: done.length ? onTime.length / done.length : null,
    typicalH: b.accept.median + b.process.median, slowH: b.accept.p80 + b.process.p80,
  };
}

export function institutionalForecasts(s: AppState, now: number, existing: RiskAssessment[], profiles: Record<string, SiteProfile> = SITE_PROFILES): RiskAssessment[] {
  const out: RiskAssessment[] = [];
  for (const e of s.gov ?? []) {
    for (const site of e.sites) {
      const p = profiles[site.id];
      if (!p) continue;
      const f: RiskFactor[] = [];
      const actions: L[] = [];
      const add = (id: string, points: number, source: DataSource, ar: string, en: string) => f.push({ id, points, source, label: { ar, en } });
      const act = (ar: string, en: string) => actions.push({ ar, en });

      // criticality
      if (p.tier === 1) add('criticality', 2, 'synthetic_exposure', `موقع حرج من الدرجة الأولى (${SITE_ROLE_LABEL[p.role].ar})`, `Tier-1 critical site (${SITE_ROLE_LABEL[p.role].en})`);
      else if (p.tier === 2) add('criticality', 1, 'synthetic_exposure', `موقع مهم (${SITE_ROLE_LABEL[p.role].ar})`, `Important site (${SITE_ROLE_LABEL[p.role].en})`);

      // structural exposure
      if (p.fiberEntries === 1) {
        add('single_entry', 1, 'synthetic_exposure', 'مدخل ألياف واحد للموقع (نقطة فشل واحدة)', 'Single fiber entry into the site (single point of failure)');
        act('طلب مدخل ألياف ثانٍ بمسار مختلف عند تجديد العقد', 'Request a second fiber entry on a different path at contract renewal');
      }
      if (p.fiberRoute !== 'underground') add('aerial', 1, 'synthetic_exposure', p.fiberRoute === 'aerial' ? 'مسار الألياف هوائي' : 'جزء من مسار الألياف هوائي', p.fiberRoute === 'aerial' ? 'Aerial fiber route' : 'Partly aerial fiber route');

      // backup readiness
      const br = backupReadiness(s, site, p);
      if (!br.backup) {
        add('no_backup', 2, 'demo_contracts', 'لا يوجد خط احتياطي متعاقد عليه للموقع', 'No contracted backup link at the site');
        act('التعاقد على خط احتياطي من مقدم خدمة مختلف وبمسار مختلف', 'Contract a backup link from a different provider on a different path');
      } else {
        if (br.broken) {
          add('backup_down', 2, 'demo_cases', 'الخط الاحتياطي معطل حاليًا (حالة مفتوحة)', 'The backup link is currently down (open case)');
          act('متابعة إصلاح الخط الاحتياطي كأولوية لأنه خط الأمان الوحيد', 'Prioritise repairing the backup link — it is the only safety net');
        }
        if (!br.diverse) add('backup_same_provider', 1, 'demo_contracts', 'الخط الاحتياطي من نفس مقدم الخط الرئيسي', 'The backup link is from the same provider as the primary');
        if (!p.autoFailover) {
          add('manual_failover', 1, 'synthetic_exposure', 'التحويل إلى الخط الاحتياطي يدوي', 'Switching to the backup link is manual');
          act('توثيق خطوات التحويل اليدوي وتدريب المناوبين عليها، ودراسة التحويل التلقائي', 'Document and drill the manual switch-over; consider automatic failover');
        }
        if (!br.tested) {
          add('backup_untested', 1, 'synthetic_exposure', p.backupTestedDaysAgo === null ? 'لم يُختبر الخط الاحتياطي من قبل' : `آخر اختبار للخط الاحتياطي قبل ${p.backupTestedDaysAgo} يومًا`, p.backupTestedDaysAgo === null ? 'The backup link has never been tested' : `Backup link last tested ${p.backupTestedDaysAgo} days ago`);
          act('اختبار الخط الاحتياطي خلال 7 أيام وتسجيل النتيجة', 'Test the backup link within 7 days and record the result');
        }
      }
      if (p.powerBackupHours < 4) {
        add('power', 1, 'synthetic_exposure', `احتياطي الطاقة لمعدات الشبكة ${p.powerBackupHours} ساعة فقط`, `Only ${p.powerBackupHours} h of backup power for network equipment`);
        act('رفع سعة UPS أو ربط معدات الشبكة بالمولد', 'Extend UPS capacity or put network equipment on the generator');
      }

      // provider history and contract (primary provider)
      const primaryId = br.primary?.providerId;
      if (primaryId) {
        const ph = providerHistory(s, e, primaryId, now);
        if (ph.onTimeRate !== null && ph.resolved >= 3 && ph.onTimeRate < 0.8) {
          add('provider_history', 1, 'demo_cases', `مقدم الخط الرئيسي أنهى ${Math.round(ph.onTimeRate * 100)}٪ من حالات الجهة ضمن مهلة العقد (آخر ${HISTORY_DAYS} يومًا)`, `The primary provider resolved ${Math.round(ph.onTimeRate * 100)}% of this institution’s cases within the contract SLA (last ${HISTORY_DAYS} days)`);
          act('مراجعة أداء مقدم الخدمة مقابل العقد في اجتماع الأداء القادم', 'Review the provider’s performance against the contract at the next performance review');
        }
        if (ph.contract && ph.slowH > ph.contract.slaHours) {
          add('contract_gap', 1, 'demo_contracts', `في الحالات الأبطأ يحتاج المزود ${round1(ph.slowH)} ساعة، ومهلة العقد ${ph.contract.slaHours} ساعات`, `In slower cases the provider needs ${round1(ph.slowH)} h; the contract SLA is ${ph.contract.slaHours} h`);
          act('الاتفاق مع المزود على مسار تصعيد وقطع غيار في الموقع للحالات الحرجة', 'Agree an escalation path and on-site spares with the provider for critical cases');
        }
      }
      const recent = s.cases.filter((c) => c.gov?.siteId === site.id && now - new Date(c.createdAt).getTime() <= 30 * DAY);
      if (recent.length >= 2) add('repeat', 1, 'demo_cases', `${recent.length} أعطال في الموقع خلال آخر 30 يومًا`, `${recent.length} disruptions at the site in the last 30 days`);

      // existing risk assessments touching the site (strongest of each kind counted once)
      const touching = existing.filter((r) => r.affected.siteIds.includes(site.id));
      const strongest = (kind: RiskAssessment['kind']) => touching.filter((r) => r.kind === kind).sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level])[0];
      for (const kind of ['escalation', 'weather', 'sla'] as const) {
        const r = strongest(kind);
        if (!r) continue;
        const pts = LEVEL_RANK[r.level] >= LEVEL_RANK.elevated ? 2 : 1;
        const name = { escalation: { ar: 'توقع توسّع حادثة', en: 'incident escalation forecast' }, weather: { ar: 'مخاطر طقس', en: 'weather risk' }, sla: { ar: 'خطر تجاوز مهلة', en: 'deadline risk' } }[kind];
        const lv = LEVEL_NAME[r.level];
        f.push({ id: `existing_${kind}`, points: pts, source: r.sources[0], label: { ar: `يتأثر الموقع بـ${name.ar} (مستوى "${lv.ar}")`, en: `The site is affected by a ${name.en} (${lv.en.toLowerCase()} level)` } });
      }

      // detected disruption (fact, reported as context)
      const open = s.cases.filter((c) => isOpen(c) && c.gov?.siteId === site.id);
      if (open.length) add('active_disruption', 1, 'demo_cases', `يوجد عطل مكتشف ومفتوح في الموقع الآن (${open.map((c) => c.id).join('، ')})`, `A detected disruption is open at the site now (${open.map((c) => c.id).join(', ')})`);

      const points = f.reduce((a, x) => a + x.points, 0);
      const level = levelFor(points, INSTITUTIONAL_THRESHOLDS);
      if (level === 'low') continue;
      if (e.critical && touching.length) act('إبلاغ الإدارة المناوبة بخطة استمرارية الخدمة للموقع', 'Brief the duty management on the site’s continuity plan');

      out.push({
        id: `inst:${site.id}`,
        kind: 'institutional', status: 'forecast', level, points, maxPoints: INSTITUTIONAL_MAX_POINTS,
        title: { ar: `المخاطر التشغيلية — ${site.name.ar}`, en: `Operational risk — ${site.name.en}` },
        factors: f,
        window: { from: new Date(now).toISOString(), to: new Date(now + HORIZON_H * HOUR).toISOString() },
        affected: {
          providerIds: [...new Set(site.services.map((v) => v.providerId))], services: ['enterprise'], regions: [site.region],
          orgIds: [e.id, ...new Set(site.services.map((v) => v.providerId))], entityIds: [e.id], siteIds: [site.id],
          serviceIds: site.services.map((v) => v.id), caseIds: open.map((c) => c.id),
        },
        actions: actions.length ? actions : [{ ar: 'لا إجراء عاجل؛ متابعة دورية', en: 'No urgent action; routine follow-up' }],
        sources: [...new Set(f.map((x) => x.source))],
        limitations: [
          { ar: 'ملف تعرّض البنية التحتية وجاهزية الطاقة والتبريد افتراضي لأغراض العرض.', en: 'Infrastructure exposure, power and cooling profiles are synthetic, for demonstration.' },
          { ar: 'تقييم تخطيطي لأفق 72 ساعة؛ النقاط مؤشر وليست احتمالًا معايَرًا.', en: 'A 72-hour planning assessment; points are an indicator, not a calibrated probability.' },
          { ar: 'لا يُربط مقدم خدمة مؤسسي بمزود أفراد إلا بربط مؤكد.', en: 'Institutional providers are not linked to consumer providers unless a link is confirmed.' },
        ],
        metrics: {
          siteRole: p.role, tier: p.tier, users: site.users, backupReadiness: br.state,
          primaryProvider: primaryId ?? null, existingRisks: touching.map((r) => r.id).join(',') || null,
          activeCases: open.length,
        },
      });
    }
  }
  return out;
}
