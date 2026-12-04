import { examples, type Product } from './catalog';
import { emptyFilters, filterExamples, filterParams, type Filters } from './discovery';
import { resolveBackendOrigin, type DeploymentMode } from './deployment-mode';
export async function backendOrigin() {
  const config: DeploymentMode = { BACKEND_URL: process.env.BACKEND_URL, DEMO_MODE: process.env.DEMO_MODE, APP_ENV: process.env.APP_ENV };
  try {
    const { env } = await import('cloudflare:workers');
    const runtime = env as DeploymentMode;
    config.BACKEND_URL = runtime.BACKEND_URL ?? config.BACKEND_URL;
    config.DEMO_MODE = runtime.DEMO_MODE ?? config.DEMO_MODE;
    config.APP_ENV = runtime.APP_ENV ?? config.APP_ENV;
  } catch {}
  return resolveBackendOrigin(config);
}
export type Catalog = { items: Product[]; preview: boolean; totalItems: number; totalPages: number; filters: Filters };
export class CatalogReadError extends Error {
  constructor(public readonly status: number, public readonly reference: string) {
    super(status === 429 ? 'Too many requests. Wait a moment before trying again.'
      : status === 404 ? 'The project catalogue could not be found.'
        : 'The project catalogue is temporarily unavailable. Try loading it again.');
    this.name = 'CatalogReadError';
  }
}

function catalogFailure(status: number, response?: Response): never {
  const supplied = response?.headers.get('X-Request-ID');
  const reference = supplied && /^[a-zA-Z0-9_-]{1,64}$/.test(supplied) ? supplied : crypto.randomUUID();
  console.error('catalogue_read_failed', {status, reference});
  throw new CatalogReadError(status, reference);
}

function isCatalogPage(value: unknown): value is Pick<Catalog, 'items' | 'totalItems' | 'totalPages'> {
  if (!value || typeof value !== 'object') return false;
  const {items, totalItems, totalPages} = value as Record<string, unknown>;
  return Array.isArray(items)
    && items.every(item => item && typeof item === 'object'
      && ['id','slug','title','builder','builderSlug','technology','summary'].every(key => typeof item[key] === 'string'))
    && typeof totalItems === 'number' && Number.isSafeInteger(totalItems) && totalItems >= items.length
    && typeof totalPages === 'number' && Number.isSafeInteger(totalPages) && totalPages >= 0;
}

export async function getCatalog(filters: Filters = emptyFilters, builder = ''): Promise<Catalog> {
  const origin = await backendOrigin();
  if (!origin) {
    const items = filterExamples(builder ? examples.filter(p => p.builderSlug === builder) : examples, filters);
    return { items, preview: true, totalItems: items.length, totalPages: 1, filters };
  }
  const params = filterParams(filters); params.set('size', '12');
  if (builder) params.set('builder', builder);
  const res = await fetch(origin + '/api/v1/products?' + params, {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  }).catch(() => catalogFailure(503));
  if (!res.ok) catalogFailure(res.status, res);
  const data: unknown = await res.json().catch(() => catalogFailure(502, res));
  if (!isCatalogPage(data)) catalogFailure(502, res);
  return { items:data.items, totalItems:data.totalItems, totalPages:data.totalPages, preview:false, filters };
}
export async function getProduct(slug: string): Promise<(Product & { builderAvatarUrl?: string }) | undefined> {
  const origin = await backendOrigin();
  if (!origin) return examples.find(p => p.slug === slug);
  const r = await fetch(origin + '/api/v1/products/' + encodeURIComponent(slug), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return undefined;
  if (!r.ok) throw Error('Project unavailable');
  return r.json();
}
