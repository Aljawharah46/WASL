/**
 * Application-level interpretation of a SPOKEN answer to "do you approve the summary?".
 * Deterministic (no LLM): only an explicit approval word counts as approval; a plain "yes",
 * hesitation or anything else is "unclear" and triggers a clarification. Approval then goes
 * through exactly the same approve() path as the on-screen button.
 */
const norm = (t: string) => t.toLowerCase()
  .replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/['’]/g, '') // "don't" → "dont" (must stay one word for the negation check)
  .replace(/[.,،!؟?«»"]/g, ' ').replace(/\s+/g, ' ').trim();

const APPROVE = /(^| )(اعتمد|اعتمده|اعتمدها|اعتمدوه|اوافق|موافق|موافقه|اؤكد|اكد|approve|approved|i approve|confirm|i confirm|i agree)( |$)/;
const CORRECT = /(^| )(تعديل|عدل|عدلي|اعدل|صحح|تصحيح|غلط|خطا|مو صحيح|غير صحيح|ابي اغير|change|edit|correct it|wrong|not right|fix)( |$)/;
const NEGATION = /(^| )(لا|ما|مو|لست|مب|not|dont|do not|no|never)( |$)/;

export type ApprovalIntent = 'approve' | 'correct' | 'unclear';

export function classifyApproval(text: string): ApprovalIntent {
  const t = norm(text);
  if (!t) return 'unclear';
  if (CORRECT.test(t)) return 'correct';
  if (APPROVE.test(t) && !NEGATION.test(t)) return 'approve';
  if (/^(لا|no|nope)( |$)/.test(t)) return 'correct';
  return 'unclear';
}
