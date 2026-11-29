import Link from 'next/link';
import {ReportForm} from '../components/forms';
import {getProduct} from '@/lib/server';

type SearchParams = Promise<{product?: string | string[]; productSlug?: string | string[]; educationReleaseId?: string | string[]}>;

function UnavailableReport({title, message}: {title: string; message: string}) {
  return <main id="main" className="wrap structured-form-page">
    <section className="panel structured-report">
      <header className="structured-form-header"><h1>{title}</h1><p>{message}</p></header>
      <Link className="button primary" href="/report">Report different content</Link>
    </section>
  </main>;
}

export default async function Page({searchParams}: {searchParams: SearchParams}) {
  const {product, productSlug, educationReleaseId} = await searchParams;

  // Old moderation and exact-artifact links identify the record by ID.
  if (educationReleaseId !== undefined) {
    if (typeof educationReleaseId !== 'string' || !educationReleaseId || typeof product !== 'string' || !product) {
      return <UnavailableReport title="This artifact report link is incomplete" message="Open the reviewed artifact again to report that exact education release." />;
    }
    return <ReportForm key={educationReleaseId + ':' + product} context={{kind: 'education', targetId: product, educationReleaseId}} />;
  }

  if (productSlug !== undefined) {
    const project = typeof productSlug === 'string' && /^[a-z0-9-]{1,180}$/.test(productSlug)
      ? await getProduct(productSlug)
      : undefined;
    if (!project || project.slug !== productSlug) return <UnavailableReport title="This project is unavailable" message="The project is no longer publicly listed. You can still report content using its record ID." />;
    const {id, slug, title, builder, illustrative} = project;
    return <ReportForm key={id} context={{kind: 'project', project: {id, slug, title, builder, illustrative}}} />;
  }

  const initialTargetId = typeof product === 'string' ? product : '';
  return <ReportForm key={initialTargetId} context={{kind: 'generic', initialTargetId}} />;
}
