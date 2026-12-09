// Pure payload construction. No customer names, emails, or memorial content.
export const GA4_MEASUREMENT_ID = 'G-SLX50BGDQK';
export type Ga4Context = { clientId: string; sessionId?: string };
export type PaidCheckout = {
  id: string; livemode: boolean; payment_status: string;
  amount_total: number | null; currency: string | null;
  total_details?: { amount_tax: number | null } | null;
  metadata: Record<string, string> | null;
};
export function parseGa4Context(value: unknown): Ga4Context | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  const clientId = typeof data.clientId === 'string' ? data.clientId : '';
  // Accept only the numeric GA web-client identifier, never arbitrary text/PII.
  if (!/^\d{1,20}\.\d{1,20}$/.test(clientId)) return null;
  const sessionId = typeof data.sessionId === 'string' && /^\d{1,16}$/.test(data.sessionId)
    ? data.sessionId : undefined;
  return { clientId, ...(sessionId ? { sessionId } : {}) };
}
export function buildGa4Purchase(session: PaidCheckout, paidAtSeconds: number) {
  const m = session.metadata || {};
  if (!session.livemode || session.payment_status !== 'paid' || !session.id.startsWith('cs_live_')) return null;
  const type = m.checkoutType || m.type || 'standard';
  const standard = type === 'standard' && ['basic', 'plus', 'premium'].includes(m.plan);
  const presentation = type === 'celebration_presentation';
  const upgrade = type === 'upgrade' &&
    ['free:basic', 'free:plus', 'free:premium',
     'basic:plus', 'basic:premium', 'plus:premium']
      .includes(`${m.fromPlan}:${m.toPlan}`);

  const gift = type === 'gift' &&
    ['basic', 'plus', 'premium'].includes(m.plan) &&
    ['personal', 'memorial'].includes(m.giftType);
  const videoPack =
    (type === 'extra_videos' && m.plan === 'extra_videos') ||
    type === 'premium_video_pack';

  if (!standard && !presentation && !upgrade && !gift && !videoPack) return null;

  const purchaseCategory = presentation
    ? 'standalone_presentation'
    : gift ? 'gift_purchase'
    : videoPack ? 'additional_video_minutes'
    : standard || (upgrade && m.fromPlan === 'free')
      ? 'new_paid_memorial'
      : 'paid_plan_upgrade';

  const purchasedPlan = upgrade ? m.toPlan : m.plan;
  const total = session.amount_total, tax = session.total_details?.amount_tax ?? 0;
  if (!Number.isSafeInteger(total) || total! <= 0 || !Number.isSafeInteger(tax) || tax < 0 || tax > total!) return null;
  if (!session.currency || !/^[a-zA-Z]{3}$/.test(session.currency) || !Number.isSafeInteger(paidAtSeconds) || paidAtSeconds <= 0) return null;
  const context = parseGa4Context({ clientId: m.ga4_client_id, sessionId: m.ga4_session_id });
  const value = (total! - tax) / 100;
  if (value <= 0) return null;
  const itemId = presentation ? 'celebration_presentation'
    : videoPack ? type
    : gift ? 'gift_' + purchasedPlan
    : purchasedPlan;
  const params = {
    transaction_id: session.id, value, currency: session.currency.toUpperCase(),
    ...(context?.sessionId ? { session_id: Number(context.sessionId) } : {}),
    engagement_time_msec: 1,
    ...(standard || upgrade || gift ? { plan: purchasedPlan } : {}), purchase_category: purchaseCategory,
    product_type: presentation ? 'celebration_presentation'
      : gift ? 'gift'
      : videoPack ? 'video_pack' : 'memorial',
    ...(gift ? { memorial_type: m.giftType === 'personal' ? 'living' : 'departed' } : {}),
    ...(!presentation && !gift && ['living', 'departed'].includes(m.memorial_type)
      ? { memorial_type: m.memorial_type } : {}),
    items: [{ item_id: itemId, item_name: presentation ? 'Celebration of Life Presentation' : videoPack ? 'Additional Video Memories'
      : gift ? 'MyEMemorial Gift'
      : purchasedPlan + ' MyEMemorial', price: value, quantity: 1 }],
  };
  return {
    transactionId: session.id,
    owner: m.ga4_owner === 'server' ? 'server' : 'browser',
    context,
    payload: context ? { client_id: context.clientId,
      consent: {
        ad_user_data: "DENIED",
        ad_personalization: "DENIED"
      } as const, timestamp_micros: paidAtSeconds * 1000000, events: [
      { name: 'purchase', params },
      ...(purchaseCategory === 'new_paid_memorial' ? [{
        name: 'new_paid_memorial_purchase',
        params: {
          transaction_id: session.id,
          plan: purchasedPlan,
          engagement_time_msec: 1,
          ...(context.sessionId ? { session_id: Number(context.sessionId) } : {}),
          ...(['living', 'departed'].includes(m.memorial_type)
            ? { memorial_type: m.memorial_type } : {})
        }
      }] : [])
    ] } : null,
    paidAt: new Date(paidAtSeconds * 1000).toISOString(),
  };
}
