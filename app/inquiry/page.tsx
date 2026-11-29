import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {InquiryForm} from '../components/forms';
import {backendOrigin,getProduct} from '@/lib/server';

export default async function Page({searchParams}:{searchParams:Promise<{product?:string|string[];requestType?:string|string[]}>}) {
 const {product,requestType}=await searchParams;
 const initialProduct=typeof product==='string'&&product?await getProduct(product):undefined;
 if(!initialProduct)return <main id="main" className="wrap structured-form-page">
  <section className="panel structured-report">
   <header className="structured-form-header">
    <h1>{product?'Project unavailable':'Choose a project to inquire about'}</h1>
    <p>{product?'This project is no longer available. Explore the collection to find another builder.':'Open a project and choose an inquiry option to contact its builder.'}</p>
   </header>
   <Link className="button primary" href="/#project-collection">Explore projects <ArrowRight size={16} aria-hidden="true"/></Link>
  </section>
 </main>;
 if(!initialProduct.availableForSimilarWork||initialProduct.availability==='NOT_ACCEPTING')return <main id="main" className="wrap structured-form-page">
  <section className="panel structured-report">
   <header className="structured-form-header">
    <h1>This builder isn’t accepting inquiries</h1>
    <p>{initialProduct.builder} isn’t accepting inquiries about {initialProduct.title} right now.</p>
   </header>
   <Link className="button primary" href={'/?'+new URLSearchParams({category:initialProduct.category,availability:'AVAILABLE_NOW'})+'#project-collection'}>Find available builders <ArrowRight size={16} aria-hidden="true"/></Link>
  </section>
 </main>;
 const initialRequestType=requestType==='NEW_BUILD'?'NEW_BUILD':'SIMILAR_BUILD';
 return <InquiryForm key={initialProduct.id+':'+initialRequestType} initialProduct={initialProduct} initialRequestType={initialRequestType} preview={!(await backendOrigin())}/>;
}
