import {cacheForRequest} from 'vinext/cache';

/** Share the current public read between metadata and the page, never between requests. */
export function cachePublicDetail<T>(load:(slug:string)=>Promise<T>) {
  const readsForRequest = cacheForRequest(() => new Map<string,Promise<T>>());
  return (slug:string) => {
    const reads = readsForRequest();
    const pending = reads.get(slug);
    if (pending) return pending;
    const request = load(slug);
    reads.set(slug,request);
    return request;
  };
}
