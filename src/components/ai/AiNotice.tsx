import { Info, ShieldAlert } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { services } from '../../services';
import type { AiErrorCode, AiStatus } from '../../services/ai/client';
import { cn } from '../../lib/utils';

/** Honest label of who answers: the shared Gemini engine, or the rule-based simulation. */
export function engineLabel(status: AiStatus | null, t: (ar: string, en: string) => string, l: (x: { ar: string; en: string }) => string) {
  if (!status) return t('جارٍ التحقق من خدمة المساعد…', 'Checking assistant service…');
  return status.ai ? t('ذكاء اصطناعي: Google Gemini (نموذج أولي)', 'AI: Google Gemini (prototype)') : l(services.assistant.label);
}

/**
 * Bilingual privacy notice. Shown wherever the conversation may be processed by external
 * AI/voice services. The prototype must only be tested with fictional information.
 */
export function AiNotice({ status, voice, className }: { status: AiStatus | null; voice?: boolean; className?: string }) {
  const { t } = usePrefs();
  if (!status || (!status.ai && !(voice && (status.stt || status.tts)))) return null;
  const parts = [status.ai && 'Google Gemini', voice && (status.stt || status.tts) && 'ElevenLabs'].filter(Boolean).join(t(' و', ' and '));
  return (
    <p className={cn('flex items-start gap-2 rounded-xl border border-high/30 bg-high-bg px-3 py-2 text-xs leading-relaxed text-ink', className)}>
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-high" aria-hidden />
      <span>
        {t(`تتم معالجة محتوى المحادثة${voice ? ' والصوت' : ''} لدى خدمات خارجية (${parts}). في الخطة المجانية قد تستخدم Google المحتوى لتحسين منتجاتها. هذا نموذج أولي: استخدم معلومات وهمية فقط، ولا تشارك كلمات المرور أو رموز التحقق أو بيانات البنك أو الهوية.`,
          `Conversation${voice ? ' and audio' : ''} content is processed by external services (${parts}). On the free tier, Google may use the content to improve its products. This is a prototype: use fictional information only and never share passwords, verification codes, bank or ID details.`)}
      </span>
    </p>
  );
}

/** Visible notice when the AI service failed and the rule-based fallback answered. */
export function FallbackNotice({ reason }: { reason: AiErrorCode | null }) {
  const { t } = usePrefs();
  if (!reason) return null;
  const why = reason === 'quota' || reason === 'rate_limited'
    ? t('تم بلوغ حد الاستخدام المجاني مؤقتًا.', 'The free usage limit was reached for now.')
    : reason === 'timeout' ? t('لم تستجب الخدمة في الوقت المحدد.', 'The service did not respond in time.')
      : t('خدمة الذكاء الاصطناعي غير متاحة مؤقتًا.', 'The AI service is temporarily unavailable.');
  return (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-canvas px-3 py-2 text-xs text-ink">
      <Info className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
      {why} {t('يكمل المساعد الاحتياطي القائم على القواعد (ليس ذكاءً اصطناعيًا) دون فقدان ما جمعناه.', 'The rule-based fallback assistant (not AI) continues without losing what was collected.')}
    </p>
  );
}
