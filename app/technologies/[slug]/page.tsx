import TaxonomyGallery from '@/app/components/taxonomy-gallery';
import {parseTaxonomyFilters,taxonomyPage} from '@/lib/taxonomy-page';
import {seoSettings} from '@/lib/seo';
import {notFound} from 'next/navigation';
type Props={params:Promise<{slug:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export async function generateMetadata({params,searchParams}:Props){const {slug}=await params;const data=await taxonomyPage('technologies',slug);const settings=await seoSettings();const filtered=Object.keys(await searchParams).length>0;const title=data?data.item.name+' — Real projects and builders':'Projects';return {title,description:'Explore approved software projects and the builders behind them.',alternates:{canonical:'/technologies/'+slug},robots:{index:!filtered&&!!data&&settings.index&&data.catalog.totalItems>=3,follow:settings.index}}}
export default async function Page({params,searchParams}:Props){const {slug}=await params;const filters=parseTaxonomyFilters(await searchParams,'technology');if(!filters)notFound();return <TaxonomyGallery kind='technologies' slug={slug} filters={filters}/>}
