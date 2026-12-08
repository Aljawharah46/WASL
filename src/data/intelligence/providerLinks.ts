/**
 * WASL Intelligence — explicit mapping between institutional provider IDs (Enterprise & Government
 * Portal: prov-a / prov-b / prov-c) and customer-side provider IDs (sahab, ofoq, madar, nitaq).
 *
 * In the current SYNTHETIC dataset they are separate fictional companies with different names, so no
 * link is confirmed and the risk engine never joins customer complaints with institutional sites.
 * A link is only used when `confirmed` is true here — never inferred from similar names, regions or
 * services. The engine also accepts a mapping as an argument (used by the automated tests).
 */
export interface ProviderLink {
  institutionalId: string;
  customerSideId: string | null;
  confirmed: boolean;
  note: string;
}

export const PROVIDER_LINKS: ProviderLink[] = [
  { institutionalId: 'prov-a', customerSideId: null, confirmed: false, note: 'شبكة الأفق has no consumer brand in the demo data' },
  { institutionalId: 'prov-b', customerSideId: null, confirmed: false, note: 'نطاق is a different company from ركيزة (id "nitaq") — ids are not related' },
  { institutionalId: 'prov-c', customerSideId: null, confirmed: false, note: 'مدار نت has no consumer brand in the demo data' },
];

/** Customer-side provider id → institutional provider id, confirmed links only. */
export function confirmedLinks(links: ProviderLink[] = PROVIDER_LINKS) {
  const m = new Map<string, string>();
  for (const l of links) if (l.confirmed && l.customerSideId) m.set(l.customerSideId, l.institutionalId);
  return m;
}
