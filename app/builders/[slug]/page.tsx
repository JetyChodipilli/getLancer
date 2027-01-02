import {Suspense} from 'react';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowUpRight,CalendarDays} from 'lucide-react';
import {BuilderCollegeProjects,BuilderComponents} from '@/app/components/builder-contributions';
import BuilderEvent from '@/app/components/builder-event';
import ExternalLink from '@/app/components/external-link';
import Preview from '@/app/components/preview';
import PublisherContact from '@/app/components/publisher-contact';
import ProfileAvatar from '@/app/components/profile-avatar';
import PublicReviews,{type PublicReview} from '@/app/components/public-reviews';
import StructuredData from '@/app/components/structured-data';
import {availabilityLabel} from '@/lib/catalog';
import {collegeCatalog,componentCatalog} from '@/lib/component-server';
import {demoProjectPath} from '@/lib/demo-links';
import {emptyFilters,parseFilters} from '@/lib/discovery';
import {profileAvatarUrl} from '@/lib/profile-avatar';
import {cachePublicDetail} from '@/lib/public-detail-cache';
import {recordPage} from '@/lib/record-page';
import {backendOrigin,getCatalog} from '@/lib/server';
import './public-portfolio.css';

type BuilderProfile = {
  id?:string; avatarUrl?:string; displayName:string; headline:string; bio:string; availabilityStatus:string;
  bookedUntil?:string; githubUrl?:string; linkedinUrl?:string; websiteUrl?:string; country?:string; timeZone?:string;
  languages?:string; availabilityConfirmedAt?:string; responseSample?:number; responseRate?:number; medianResponseHours?:number;
};
type Props = {params:Promise<{slug:string}>;searchParams:Promise<{page?:string|string[]}>};

const loadProfile = cachePublicDetail(async (slug):Promise<BuilderProfile|undefined> => {
  const origin = await backendOrigin();
  if (!origin) return undefined;
  const response = await fetch(origin+'/api/v1/builders/'+encodeURIComponent(slug),{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if (response.status === 404) return undefined;
  if (!response.ok) throw Error('Builder profile is temporarily unavailable.');
  return response.json();
});

export async function generateMetadata({params}:Pick<Props,'params'>) {
  const {slug} = await params;
  const profile = await loadProfile(slug).catch(()=>undefined);
  const title = profile ? profile.displayName+' — Builder' : 'Builder profile';
  const description = profile?.headline || profile?.bio?.slice(0,160) || 'Discover demonstrated software work and meet its builder.';
  return {
    title,description,alternates:{canonical:'/builders/'+encodeURIComponent(slug)},
    openGraph:{title,description,type:'profile'},twitter:{card:'summary',title,description},
  };
}

async function ComponentProof({slug}:{slug:string}) {
  const result = await componentCatalog(new URLSearchParams({builder:slug})).catch(()=>null);
  const items = result?.data?.items;
  return <BuilderComponents slug={slug} initialItems={Array.isArray(items)?items:null}/>;
}

async function CollegeProof({slug}:{slug:string}) {
  const result = await collegeCatalog(new URLSearchParams({builder:slug})).catch(()=>null);
  const data = result?.data;
  return <BuilderCollegeProjects slug={slug} initialItems={Array.isArray(data?.items)?data.items:null} hasMore={data?.hasMore===true}/>;
}

async function BuilderReviews({slug,origin}:{slug:string;origin:string}) {
  const reviews = await fetch(origin+'/api/v1/builders/'+encodeURIComponent(slug)+'/reviews?page=0',{cache:'no-store',signal:AbortSignal.timeout(15000)})
    .then(async response=>{
      if (!response.ok) throw Error('Client reviews are temporarily unavailable.');
      return recordPage<PublicReview>(await response.json());
    })
    .catch(()=>null);
  return <PublicReviews slug={slug} initialPage={reviews} initialError={reviews?'':'Client reviews are temporarily unavailable. Retry loading them.'}/>;
}

export default async function Builder({params,searchParams}:Props) {
  const [{slug},{page:requestedPage}] = await Promise.all([params,searchParams]);
  const page = typeof requestedPage === 'string' ? parseFilters(new URLSearchParams({page:requestedPage})).page : 0;
  const [origin,connectedProfile,catalog] = await Promise.all([
    backendOrigin(),
    loadProfile(slug),
    getCatalog({...emptyFilters,page},slug).catch(()=>null),
  ]);
  const sample = !origin ? catalog?.items[0] : undefined;
  const profile:BuilderProfile|undefined = sample ? {
    displayName:sample.builder,headline:'Independent software builder',bio:'Builds thoughtful software for everyday business problems.',
    availabilityStatus:sample.availability,bookedUntil:sample.bookedUntil,
  } : connectedProfile;
  if (!profile) notFound();

  const builderPath = '/builders/'+encodeURIComponent(slug);
  const portfolioPath = (target:number) => builderPath+(target ? '?page='+target : '')+'#selected-work';
  const contactProject = profile.availabilityStatus === 'NOT_ACCEPTING' ? undefined
    : catalog?.items.find(project=>project.availableForSimilarWork&&project.availability!=='NOT_ACCEPTING');
  const profileDetails = [profile.country,profile.timeZone,profile.languages].filter(Boolean).join(' · ');

  return <main className="wrap builder-public" id="main">
    {origin && <StructuredData data={{'@context':'https://schema.org','@type':'Person',name:profile.displayName,description:profile.headline}}/>}
    {origin && profile.id && <BuilderEvent id={profile.id}/>}
    <Link href="/" className="link">← Explore projects</Link>
    <header className="intro builder-public-intro">
      <div className="builder-profile-heading">
        <ProfileAvatar className="profile-avatar-large" name={profile.displayName} src={profileAvatarUrl(profile.avatarUrl)}/>
        <div><h1>{profile.displayName}</h1>{profile.headline&&<p>{profile.headline}</p>}</div>
      </div>
      <p className="public-builder-availability"><CalendarDays size={16} aria-hidden="true"/>{availabilityLabel(profile.availabilityStatus,profile.bookedUntil)}</p>
      <div className="builder-profile-actions">
        <Link className="button" href="#selected-work">View selected work</Link>
        {contactProject && (origin
          ? <PublisherContact profile product={{...contactProject, builderAvatarUrl: profile.avatarUrl}}/>
          : <Link className="button primary" href={demoProjectPath('inquiry',contactProject.slug)}>Try a sample inquiry <ArrowUpRight size={16} aria-hidden="true"/></Link>)}
      </div>
      {contactProject&&<p className="builder-profile-contact-context">Your inquiry will reference {contactProject.title}.</p>}
    </header>
    {profile.bio&&<p className="prose">{profile.bio}</p>}
    {origin&&<p className="muted">Availability last confirmed: {profile.availabilityConfirmedAt?new Date(profile.availabilityConfirmedAt).toLocaleDateString():'Not yet confirmed'}</p>}
    {profile.responseRate!==undefined && <p className="panel">Responded to {Math.round(profile.responseRate)}% of {profile.responseSample} qualified inquiries{profile.medianResponseHours!=null&&<> · Typical first response: {Math.round(profile.medianResponseHours)} hours</>}. Inquiries have at least 48 hours of observation; confirmed spam is excluded.</p>}
    {profileDetails&&<p className="muted">{profileDetails}</p>}
    {(profile.websiteUrl||profile.githubUrl||profile.linkedinUrl)&&<div className="policy-links">
      <ExternalLink className="link" href={profile.websiteUrl}>Website ↗</ExternalLink>
      <ExternalLink className="link" href={profile.githubUrl}>GitHub ↗</ExternalLink>
      <ExternalLink className="link" href={profile.linkedinUrl}>LinkedIn ↗</ExternalLink>
    </div>}
    {catalog?.preview && <div className="samplebar">Illustrative builder profile.</div>}
    <section id="selected-work" aria-labelledby="selected-work-title" className="builder-public-portfolio">
      <h2 id="selected-work-title">Selected work</h2>
      {catalog ? <>
        {catalog.items.length>0 && <div className="catalog-grid">{catalog.items.map(project=><article key={project.id}>
          <Link href={'/products/'+encodeURIComponent(project.slug)} aria-label={project.title} className="builder-portfolio-link">
            <div className="thumbnail"><Preview product={project}/></div><h3>{project.title}</h3>
          </Link>
          <p className="summary">{project.summary}</p>
        </article>)}</div>}
        {!catalog.items.length && <p>{origin&&page>0?'No public showcases on this page.':'No active public showcases at the moment.'}</p>}
        {origin && (page>0 || catalog.totalPages>1) && <nav aria-label="Portfolio pages" className="builder-portfolio-pages">
          {page>0 && <Link className="button" href={portfolioPath(page<catalog.totalPages?page-1:0)}>{page<catalog.totalPages?'Previous projects':'First page'}</Link>}
          {page<catalog.totalPages && <span>Page {page+1} of {catalog.totalPages} · {catalog.totalItems} public projects</span>}
          {page+1<catalog.totalPages && <Link className="button" href={portfolioPath(page+1)}>More projects</Link>}
        </nav>}
      </> : <>
        <p role="status">Selected work is temporarily unavailable.</p>
        <form method="get" action={builderPath+'#selected-work'}>
          {page>0 && <input type="hidden" name="page" value={page}/>}
          <button className="button" type="submit">Retry selected work</button>
        </form>
      </>}
    </section>
    {origin && <>
      <Suspense fallback={<p role="status">Loading component contributions…</p>}><ComponentProof key={slug+':'+page} slug={slug}/></Suspense>
      <Suspense fallback={<p role="status">Loading college project contributions…</p>}><CollegeProof key={slug+':'+page} slug={slug}/></Suspense>
      <Suspense fallback={<p role="status">Loading client reviews…</p>}><BuilderReviews slug={slug} origin={origin}/></Suspense>
    </>}
    {!origin && <PublicReviews slug={slug} initialPage={{items:[],page:0,size:50,hasMore:false}}/>}
  </main>;
}
