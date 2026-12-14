import {backendOrigin,getCatalog} from './server';
import {emptyFilters,parseFilters,type Filters} from './discovery';
export function parseTaxonomyFilters(search:Record<string,string|string[]|undefined>,fixedFilter:'category'|'technology'){
 const rawPage=search.page??'0';
 if(typeof rawPage!=='string'||!/^\d+$/.test(rawPage)||Number(rawPage)>100000)return undefined;
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(search)){if(typeof value==='string'&&key!==fixedFilter)params.set(key,value);}
 return parseFilters(params,100000);
}

export async function taxonomyPage(kind:'categories'|'technologies',slug:string,filters:Filters=emptyFilters){
 const origin=await backendOrigin();if(!origin)return undefined;
 const response=await fetch(origin+'/api/v1/'+kind,{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Discovery is temporarily unavailable');
 const data=await response.json();const item=data.items.find((x:{slug:string;name:string})=>x.slug===slug);if(!item)return undefined;
 const catalog=await getCatalog({...filters,[kind==='categories'?'category':'technology']:item.name});
 return {item,catalog};
}
