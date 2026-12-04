import Explore from './components/explore';
import { CatalogReadError, getCatalog } from '@/lib/server';
import { parseFilters } from '@/lib/discovery';
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const params=await searchParams;return Object.keys(params).length?{robots:{index:false,follow:true},alternates:{canonical:'/'}}:{};}
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = new URLSearchParams();
  Object.entries(await searchParams).forEach(([k, v]) => { if (typeof v === 'string') params.set(k, v); });
  const filters=parseFilters(params);
  const catalog=await getCatalog(filters).catch((error: unknown) => {
    if (!(error instanceof CatalogReadError)) throw error;
    return {items:[],totalItems:0,totalPages:0,filters,preview:false,
      catalogFailure:{message:error.message,reference:error.reference}};
  });
  return <Explore {...catalog}/>;
}
