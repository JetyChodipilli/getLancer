import type { Capacity, SlotPricing, SlotPurchase } from './components';

export const slotPools = ['PROJECT', 'TEMPLATE', 'COMPONENT'] as const;
export type SlotPool = typeof slotPools[number];
export type ProjectCapacity = Capacity & {
  earned: number; extraUsed: number; extraLimit: number;
  regular: { free: number; used: number }; college: { free: number; used: number };
  availableRegular: number; availableCollege: number;
};
export type PublishingOverview = {
  capacities: { PROJECT: ProjectCapacity; TEMPLATE: Capacity & { legacy?: number }; COMPONENT: Capacity };
  prices: Record<SlotPool, SlotPricing>;
};
export type PublishingPurchase = SlotPurchase & { pool: SlotPool; createdAt?: string };
export const slotNames: Record<SlotPool, string> = { PROJECT: 'Project', TEMPLATE: 'Template', COMPONENT: 'Component' };
const draftPools = { regular: 'PROJECT', college: 'PROJECT', template: 'TEMPLATE', component: 'COMPONENT' } as const;
type PublishingDraftKind = keyof typeof draftPools;
const draftIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;

export function publishingSlotsHref(kind: PublishingDraftKind, draftId: string, demo = false) {
  const query = new URLSearchParams({ pool: draftPools[kind] });
  if (draftIdPattern.test(draftId)) {
    query.set('resume', kind);
    query.set('draft', draftId);
  }
  return (demo ? '/preview' : '/workspace') + '/slots?' + query;
}

export function publishingDraftPath(query: URLSearchParams, demo = false) {
  const draft = query.get('draft');
  if (!draft || !draftIdPattern.test(draft)) return undefined;
  const id = encodeURIComponent(draft), root = demo ? '/preview' : '/workspace';
  switch (query.get('resume')) {
    case 'regular':
      return (demo ? '/preview/workspace?view=publishing' : '/workspace?tab=showcases&status=DRAFT') + '#showcase-' + id;
    case 'college': return root + '/college-projects#college-context-' + id;
    case 'template': return root + '/templates?tab=releases&templateId=' + id;
    case 'component': return root + '/components#component-draft-' + id;
    default: return undefined;
  }
}

export function focusPublishingDraftAnchor(prefix: 'showcase' | 'college-context' | 'component-draft') {
  const hash = window.location.hash.slice(1), marker = prefix + '-';
  if (!hash.startsWith(marker) || !draftIdPattern.test(hash.slice(marker.length))) return false;
  const target = document.getElementById(hash);
  if (!target) return false;
  if (document.activeElement === document.body || document.activeElement === document.documentElement) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }
  return true;
}

export function slotPool(value: string | null): SlotPool {
  switch (value) {
    case 'TEMPLATE': return 'TEMPLATE';
    case 'COMPONENT': return 'COMPONENT';
    default: return 'PROJECT';
  }
}
export const projectCapacitySample: ProjectCapacity = { free: 6, purchased: 0, used: 4, limit: 6, earned: 0, extraUsed: 0, extraLimit: 0, regular: { free: 3, used: 2 }, college: { free: 3, used: 2 }, availableRegular: 1, availableCollege: 1 };
export function samplePublishing(): PublishingOverview {
  const price = { amountMinor: null, enabled: false, salesEnabled: false, configured: false, currency: 'INR', mode: 'disabled', reason: 'Purchases are disabled in this design preview.' };
  return { capacities: { PROJECT: projectCapacitySample, TEMPLATE: { free: 3, purchased: 0, used: 1, limit: 3 }, COMPONENT: { free: 3, purchased: 0, used: 3, limit: 3 } }, prices: { PROJECT: { ...price }, TEMPLATE: { ...price }, COMPONENT: { ...price } } };
}
