import { type Product } from './catalog';
export type Filters = { q: string; category: string; technology: string; projectType: string; availability: string; liveDemo: boolean; sort: string; page: number };
export const emptyFilters: Filters = { q: '', category: '', technology: '', projectType: '', availability: '', liveDemo: false, sort: 'relevance', page: 0 };
export function parseFilters(params: URLSearchParams, maxPage = 10000): Filters {
  const page = Number(params.get('page') || 0);
  return { q: (params.get('q') || '').slice(0, 200), category: params.get('category') || '', technology: params.get('technology') || '', projectType: params.get('projectType') || '', availability: params.get('availability') || '', liveDemo: params.get('liveDemo') === 'true', sort: ['relevance', 'newest', 'updated'].includes(params.get('sort') || '') ? params.get('sort')! : 'relevance', page: Number.isInteger(page) && page >= 0 && page <= maxPage ? page : 0 };
}
export function filterParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value !== '' && value !== false && !(key === 'page' && value === 0)) params.set(key, String(value)); });
  return params;
}
function collectionFilterParams(filters: Filters) {
  const params = filterParams(filters);
  if (filters.sort === 'relevance') params.delete('sort');
  return params;
}

export function discoveryCollectionHref(collection: string, filters: Filters) {
  const params = collectionFilterParams(filters);
  return collection + (params.size ? '?' + params : '') + '#project-collection';
}

export function discoveryProjectHref(slug: string, collection: string, filters: Filters) {
  const from = collectionFilterParams(filters);
  const params = new URLSearchParams();
  if (collection !== '/' || !from.size) params.set('collection', collection);
  if (from.size) params.set('from', from.toString());
  return '/products/' + encodeURIComponent(slug) + '?' + params;
}

export function discoveryReturnHref(from: string | string[] | undefined, collection: string | string[] | undefined) {
  if (collection !== undefined && (typeof collection !== 'string' || (collection !== '/' && !/^\/(solutions|technologies)\/[a-z0-9-]{1,100}$/.test(collection)))) return undefined;
  if (from !== undefined && (typeof from !== 'string' || from.length > 2048)) return undefined;
  const filters = parseFilters(new URLSearchParams(from), collection && collection !== '/' ? 100000 : 10000);
  if (collection?.startsWith('/solutions/')) filters.category = '';
  if (collection?.startsWith('/technologies/')) filters.technology = '';
  if (!collection && !collectionFilterParams(filters).size) return undefined;
  return discoveryCollectionHref(collection ?? '/', filters);
}

export function filterExamples(items: Product[], f: Filters): Product[] {
  const words = f.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return items.filter(p => (!f.category || p.category === f.category) && (!f.technology || p.technology.split(',').includes(f.technology)) && (!f.projectType || p.projectType === f.projectType) && (!f.availability || p.availability === f.availability) && (!f.liveDemo || !!p.liveUrl) && words.every(word => `${p.title} ${p.summary} ${p.description} ${p.category} ${p.technology} ${p.builder}`.toLowerCase().includes(word)))
    .sort((a, b) => f.sort === 'relevance' && f.q.trim() ? Number(b.title.toLowerCase().includes(f.q.toLowerCase())) - Number(a.title.toLowerCase().includes(f.q.toLowerCase())) || b.updatedAt.localeCompare(a.updatedAt) : b.updatedAt.localeCompare(a.updatedAt));
}
