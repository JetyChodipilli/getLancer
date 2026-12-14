import Link from 'next/link';
import {ArrowRight,ArrowUpRight} from 'lucide-react';
import {notFound} from 'next/navigation';
import Preview from './preview';
import {TaxonomyBrowseControls} from './browse-toolbar';
import {availabilityLabel} from '@/lib/catalog';
import {discoveryCollectionHref,discoveryProjectHref,type Filters} from '@/lib/discovery';
import {taxonomyPage} from '@/lib/taxonomy-page';

export default async function TaxonomyGallery({kind,slug,filters}:{kind:'categories'|'technologies';slug:string;filters:Filters}) {
 const data=await taxonomyPage(kind,slug,filters);
 if(!data)notFound();
 const {item,catalog}=data;
 const base=(kind==='categories'?'/solutions/':'/technologies/')+slug;
 const fixedFilter=kind==='categories'?'category':'technology';
 const hasCriteria=Boolean(filters.q.trim()||filters.category||filters.technology||filters.projectType||filters.availability||filters.liveDemo);
 const {page}=filters;
 return <main className="paper-taxonomy paper-marketplace" id="main">
  <header className="paper-taxonomy-head"><div className="paper-home-frame"><Link href="/" className="paper-taxonomy-back">← Explore all projects</Link><h1>{item.name}</h1><p>{kind==='categories'?'Software for your business, with the work to show for it.':'Discover what independent builders are making with '+item.name+'.'}</p></div></header>
  <section className="paper-home-frame paper-taxonomy-collection paper-collection" id="project-collection" aria-label={item.name+' projects'} tabIndex={-1}>
   <TaxonomyBrowseControls collection={base} fixedFilter={fixedFilter} filters={filters} count={catalog.totalItems} pages={catalog.totalPages}/>
   <div className="paper-project-grid">{catalog.items.map(product=>{
    const href=discoveryProjectHref(product.slug,base,filters);
    return <article className="paper-project" key={product.id}>
     <Link className="paper-project-preview" data-ui="project-preview" href={href} aria-label={'Explore '+product.title}><Preview product={product}/></Link>
     <div className="paper-project-title"><h2><Link href={href}>{product.title}</Link></h2><span>{product.technology.split(',')[0]}</span></div><p>{product.summary}</p>
     <div className="paper-project-byline"><Link href={'/builders/'+product.builderSlug}><span className="paper-maker-avatar" aria-hidden="true">{product.builder.split(' ').map(value=>value[0]).slice(0,2).join('')}</span>{product.builder}</Link><Link href={href} aria-label={'Open '+product.title}><ArrowUpRight size={20} aria-hidden="true"/></Link></div><p className="paper-taxonomy-availability">{availabilityLabel(product.availability,product.bookedUntil)}</p>
    </article>;
   })}</div>
   {!catalog.totalItems&&!hasCriteria&&<div className="paper-no-results"><h2>No projects here yet.</h2><p>Explore the full collection for another starting point.</p><Link href="/" className="button primary">Explore projects <ArrowRight size={16} aria-hidden="true"/></Link></div>}
   {catalog.totalPages>1&&page<catalog.totalPages&&<nav aria-label="Project pages" className="pagination">
    {page>0&&<Link className="button" href={discoveryCollectionHref(base,{...filters,page:page-1})}>Previous</Link>}
    <span>Page {page+1} of {catalog.totalPages}</span>
    {page+1<catalog.totalPages&&<Link className="button" href={discoveryCollectionHref(base,{...filters,page:page+1})}>Next <ArrowRight size={16} aria-hidden="true"/></Link>}
   </nav>}
  </section>
 </main>;
}
