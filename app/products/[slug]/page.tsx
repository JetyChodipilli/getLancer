import Image from 'next/image';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowLeft,ArrowUpRight,ShieldCheck} from 'lucide-react';
import DemoVideo from '@/app/components/demo-video';
import ExternalLink from '@/app/components/external-link';
import HostedDemos from '@/app/components/hosted-demos';
import Preview from '@/app/components/preview';
import ProfileAvatar from '@/app/components/profile-avatar';
import ProofEvents from '@/app/components/proof-events';
import SimilarBuilders from '@/app/components/similar-builders';
import StructuredData from '@/app/components/structured-data';
import {availabilityLabel} from '@/lib/catalog';
import {demoProjectPath} from '@/lib/demo-links';
import {filterParams,parseFilters} from '@/lib/discovery';
import {profileAvatarUrl} from '@/lib/profile-avatar';
import {cachePublicDetail} from '@/lib/public-detail-cache';
import {safeExternalUrl} from '@/lib/safe-url';
import {getProduct} from '@/lib/server';
import {showcasePricingLabel} from '@/lib/showcase-pricing';
import './project-proof.css';

type Props = {params:Promise<{slug:string}>;searchParams:Promise<{from?:string|string[]}>};
const loadProduct = cachePublicDetail(getProduct);
const demoLabels = {
  REACHABLE: 'Demo reachable',
  UNREACHABLE: 'Demo did not respond',
  BLOCKED: 'Live demo unavailable',
  UNKNOWN: 'Demo not recently checked',
} as const;

function resultsHref(from:string|string[]|undefined) {
  if (typeof from !== 'string' || from.length > 2048) return undefined;
  const params = filterParams(parseFilters(new URLSearchParams(from)));
  if (params.get('sort') === 'relevance') params.delete('sort');
  return params.size ? '/?'+params+'#project-collection' : undefined;
}

export async function generateMetadata({params}:Pick<Props,'params'>) {
  const product = await loadProduct((await params).slug);
  return {
    title: product?.title ?? 'Project not found',
    description: product?.summary,
    alternates: {canonical: product ? '/products/' + product.slug : null},
    twitter: product ? {card: 'summary', title: product.title, description: product.summary} : undefined,
    openGraph: product ? {
      title: product.title, description: product.summary, type: 'website',
      images: product.imageUrl ? [product.imageUrl] : undefined,
    } : undefined,
  };
}

export default async function Detail({params,searchParams}:Props) {
  const [{slug},{from}] = await Promise.all([params,searchParams]);
  const product = await loadProduct(slug);
  if (!product) notFound();

  const {illustrative,title,summary,builder,category,projectType,availability,bookedUntil} = product;
  const builderPath = '/builders/' + product.builderSlug;
  const inquiryPath = '/inquiry?' + new URLSearchParams({product:product.slug});
  const reportPath = illustrative ? demoProjectPath('report',product.slug) : '/report?' + new URLSearchParams({productSlug:product.slug});
  const back = resultsHref(from);
  const canInquire = product.availableForSimilarWork && availability !== 'NOT_ACCEPTING';
  const pricing = showcasePricingLabel(product);
  const hasPreviewMedia = Boolean(product.imageUrl || product.previewVideoUrl);
  const previewImage = product.imageUrl?.split('?')[0];
  const screenshots = product.media?.filter(media => media.url !== previewImage) ?? [];
  const liveUrl = safeExternalUrl(product.liveUrl);
  const demoHealth = product.demoHealth;
  const demoState = demoHealth==='REACHABLE' || demoHealth==='UNREACHABLE' || demoHealth==='BLOCKED' ? demoHealth : 'UNKNOWN';
  const blocked = Boolean(liveUrl) && demoState === 'BLOCKED';
  const checkedAt = liveUrl && demoState !== 'UNKNOWN' && product.demoCheckedAt ? new Date(product.demoCheckedAt) : null;
  const checkedDate = checkedAt && Number.isFinite(checkedAt.getTime()) ? checkedAt : null;

  return <main className="wrap project-detail" id="main">
    {!illustrative && <>
      <StructuredData data={{'@context':'https://schema.org','@type':'SoftwareApplication',
        name:title, description:summary, applicationCategory:category, creator:{'@type':'Person',name:builder}}}/>
      <ProofEvents id={product.id}/>
    </>}
    <Link href={back ?? '/'} className="project-detail-back"><ArrowLeft size={16} aria-hidden="true"/> {back ? 'Back to results' : 'Explore projects'}</Link>
    <header className="intro project-detail-intro">
      <div><p className="eyebrow">{category} / {projectType}</p><h1>{title}</h1><p>{summary}</p></div>
      {illustrative && canInquire && <div className="project-detail-actions">
        <Link className="button primary" href={demoProjectPath('inquiry',product.slug)}>Try a sample inquiry <ArrowUpRight size={16} aria-hidden="true"/></Link>
      </div>}
    </header>
    {illustrative && <p className="samplebar project-detail-sample">Illustrative project · Inquiries and reports use sample data.</p>}
    <div className="detailgrid project-detail-grid">
      <section className="project-proof panel" aria-labelledby="project-proof-title">
        <div className="project-proof-heading"><h2 id="project-proof-title">Project proof</h2>{illustrative && <span>Illustrative preview</span>}</div>
        {!illustrative && <div className="project-proof-demo">
          <div>
            <p className="project-proof-status" data-state={liveUrl ? demoState : undefined}>{liveUrl ? demoLabels[demoState] : 'No external demo linked'}</p>
            {checkedDate && <p className="project-proof-note">Last checked <time dateTime={checkedDate.toISOString()}>{new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'UTC'}).format(checkedDate)}</time>. The check tests reachability.</p>}
            {blocked && <p className="project-proof-note">Use the project proof below or report the link.</p>}
            {liveUrl && !blocked && <p className="project-proof-note">Opens in a new tab.</p>}
          </div>
          {blocked ? <Link className="project-report-link" href={reportPath}>Report this project</Link>
            : liveUrl && <ExternalLink className="button" data-proof-event="live_demo_click" href={liveUrl}>
              Open live demo <ArrowUpRight size={16} aria-hidden="true"/>
            </ExternalLink>}
        </div>}
        <div className={hasPreviewMedia ? 'detailpreview project-detail-media' : 'detailpreview'}>
          <Preview product={product} naturalAspect={hasPreviewMedia} playVideo/>
        </div>
        {screenshots.length > 0 && <div className="proofgallery">
          {screenshots.map(media=><Image key={media.id} src={media.url} alt={media.alt||'Project screenshot'} width={1200} height={675} unoptimized loading="lazy"/>)}
        </div>}
        {!product.previewVideoUrl && product.videoUrl && <DemoVideo url={product.videoUrl}/>}
        {!illustrative && <HostedDemos productId={product.id}/>}
      </section>
      <aside className="panel project-builder" aria-labelledby="project-builder-name">
        <div className="project-builder-heading">
          <ProfileAvatar name={builder} src={profileAvatarUrl(product.builderAvatarUrl)}/>
          <div><h2 id="project-builder-name">{builder}</h2><p>{illustrative?'Sample builder':'Independent software builder'}</p></div>
        </div>
        <p className="status">{availabilityLabel(availability,bookedUntil)}</p>
        {!illustrative && <p><ShieldCheck size={16} aria-hidden="true"/> Product reviewed</p>}
        {!illustrative && product.reviewSummary && <p>{product.reviewSummary.reviewCount > 0
          ? <Link className="link" href={builderPath+'#client-reviews'}>{product.reviewSummary.averageRating} / 5 · {product.reviewSummary.reviewCount} verified builder {product.reviewSummary.reviewCount===1?'review':'reviews'}</Link>
          : <span className="muted">No published client reviews yet.</span>}</p>}
        {!canInquire && <p>Currently unavailable for inquiries.</p>}
        <div className="project-detail-actions">
          {canInquire && !illustrative && <>
            <Link data-proof-event="build_similar_click" className="button primary" href={inquiryPath}>Build something similar</Link>
            <Link className="button" href={inquiryPath + '&requestType=NEW_BUILD'}>Hire this builder</Link>
          </>}
          <Link className="button" href={builderPath}>View builder profile</Link>
        </div>
        {!illustrative && <p className="muted">Discuss scope with the builder. Manage agreed milestones and connected payments in Delivery &amp; payments.</p>}
        {!blocked && <Link className="project-report-link" href={reportPath}>{illustrative?'Try a sample report':'Report this project'}</Link>}
      </aside>
      <div className="stack project-detail-body">
        {product.repositoryVerified && <p>Repository evidence reviewed for this showcase.</p>}
        <div className="prose">
          <h2>What this project solves</h2><p>{product.description}</p>
          {product.repositoryUrl && <ExternalLink href={product.repositoryUrl}>View source repository ↗</ExternalLink>}
          {pricing && <p>Indicative pricing: {pricing}</p>}
          {product.pricingNote && <p>Pricing context: {product.pricingNote}</p>}
          <h2>Builder’s contribution</h2><p>{product.contribution}</p>
          <div className="tags"><span className="tag">{product.technology}</span><span className="tag">{projectType}</span></div>
        </div>
      </div>
    </div>
    <SimilarBuilders product={product}/>
  </main>;
}
