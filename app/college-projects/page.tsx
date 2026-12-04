import Link from 'next/link';
import {ArrowUpRight,Braces,ChartNoAxesCombined,Cpu,Search} from 'lucide-react';
import {collegeCatalog} from '@/lib/component-server';
import {collegeCategories,componentLabel} from '@/lib/components';
import {parseFilters} from '@/lib/discovery';
import {educationModes,educationDifficulties,educationLabel,educationModeLabel} from '@/lib/education';
import '../kit-browse.css';

export const metadata = {title:'College projects',description:'Explore student contributions across full stack, data analytics, AI and IoT. See the problem, outcome and technology behind each project.'};

const icons = {FULL_STACK:Braces,DATA_ANALYTICS:ChartNoAxesCombined,AI_ML:Cpu,IOT:Cpu};

export default async function College({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const key of ['q','category','language','mode','difficulty','builder','page']) {
    const value = raw[key];
    if (typeof value === 'string' && value) params.set(key,value);
  }
  const {page} = parseFilters(params);
  if (page) params.set('page',String(page));
  else params.delete('page');
  const {data,preview} = await collegeCatalog(params);
  const query = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const language = params.get('language') ?? '';
  const mode = params.get('mode') ?? '';
  const difficulty = params.get('difficulty') ?? '';
  const builder = params.get('builder') ?? '';
  const filterCount = [category,language,mode,difficulty].filter(Boolean).length;
  const resetHref = '/college-projects'+(builder?'?'+new URLSearchParams({builder}):'');
  function pageHref(target:number) {
    const next = new URLSearchParams(params);
    if (target) next.set('page',String(target));
    else next.delete('page');
    return '/college-projects'+(next.size?'?'+next:'')+'#college-results';
  }

  return <main id="main" className="kit-page kit-browse-page">
    <header className="kit-catalog-head kit-college-head">
      <div>
        <h1>A project is more than its screenshot.</h1>
        <p>Explore student projects across full stack, analytics, AI and IoT. See the problem, the approach, and the contribution.</p>
      </div>
    </header>
    <form className="kit-filters kit-component-filters" method="get" action="/college-projects" aria-label="Filter college projects">
      {builder && <input type="hidden" name="builder" value={builder}/>}
      <div className="kit-search">
        <Search size={19} aria-hidden="true"/>
        <label className="sr-only" htmlFor="college-q">Search college projects</label>
        <input id="college-q" name="q" defaultValue={query} maxLength={200} placeholder="Search college projects"/>
      </div>
      <button className="button primary" type="submit">Search</button>
      {(query||filterCount>0) && <a className="button" href={resetHref}>Reset</a>}
      <details className="kit-filter-options" open={filterCount>0}>
        <summary>Filter options{filterCount>0 && ' ('+filterCount+' active)'}</summary>
        <div className="kit-filter-fields">
          <div>
            <label htmlFor="college-category">Project category</label>
            <select id="college-category" name="category" defaultValue={category}>
              <option value="">All project categories</option>
              {collegeCategories.map(([key,title])=><option key={key} value={key}>{title}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="college-language">Coding language</label>
            <input id="college-language" name="language" defaultValue={language} placeholder="For example, Python" maxLength={100}/>
          </div>
          <div>
            <label htmlFor="college-mode">Access mode</label>
            <select id="college-mode" name="mode" defaultValue={mode}>
              <option value="">All access modes</option>
              {educationModes.map(([key,label])=><option value={key} key={key}>{label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="college-difficulty">Difficulty</label>
            <select id="college-difficulty" name="difficulty" defaultValue={difficulty}>
              <option value="">All difficulties</option>
              {educationDifficulties.map(key=><option value={key} key={key}>{educationLabel(key)}</option>)}
            </select>
          </div>
        </div>
      </details>
    </form>
    <section id="college-results" aria-label="College project results" className="kit-college-results">
      <p className="kit-catalog-count">{data.totalItems} {data.totalItems===1?'college project':'college projects'}</p>
      {preview && <p className="kit-notice">Illustrative college releases and creators. You can inspect the original learning packages. The preview includes no platform review, hosted runtime or purchases.</p>}
      <div className="kit-grid">
        {data.items.map(project=>{
          const {education} = project;
          const Icon = icons[education.category as keyof typeof icons] ?? Braces;
          return <article className="kit-card kit-link-card" key={project.id}>
            <div className={'kit-college-art '+education.category.toLowerCase()} aria-hidden="true">
              <Icon size={74} strokeWidth={1}/><strong>{componentLabel(education.category)}</strong>
            </div>
            <div className="kit-card-copy">
              <div className="kit-card-meta"><span>{education.language}</span><span>{educationModeLabel(education.release?.snapshot.mode||education.mode)}</span></div>
              <h2><Link prefetch={false} href={'/college-projects/'+encodeURIComponent(project.slug)} className="kit-card-primary">{project.title}</Link></h2>
              <p>{education.problem}</p>
              <div className="kit-card-foot"><span>{project.builder}</span><span>{educationLabel(education.release?.snapshot.difficulty||education.difficulty||'BEGINNER')}</span></div>
            </div>
          </article>;
        })}
      </div>
      {!data.items.length && <section className="kit-empty">
        <h2>No college projects found.</h2>
        <p>{query||filterCount>0?'Try another language or category.':'Public college releases appear here after review.'}</p>
        {(query||filterCount>0) && <a href={resetHref} className="button">Clear filters</a>}
      </section>}
      {(page>0||data.hasMore) && <nav className="kit-actions kit-result-pages" aria-label="College project result pages">
        {page>0 && <Link prefetch={false} className="button" href={pageHref(page-1)}>← Previous page</Link>}
        <span>Page {page+1}</span>
        {data.hasMore && <Link prefetch={false} className="button" href={pageHref(page+1)}>Next page →</Link>}
      </nav>}
    </section>
    <section className="kit-footer-callout">
      <div><h2>Show what you contributed.</h2><p>Publish category evidence and an exact source package with your existing showcase. Free learning does not need a purchase. Paid source requires reviewed terms and merchant activation.</p></div>
      <Link prefetch={false} href="/workspace/college-projects" className="button primary">Publish a learning release <ArrowUpRight size={16} aria-hidden="true"/></Link>
    </section>
  </main>;
}
