import {readFileSync} from 'node:fs';
import {expect,test as base,type Page} from '@playwright/test';
import {resetCiRateBudgets} from '../../scripts/ci-connected-budget.mjs';

export const test=base.extend<{isolatedRateBudgets:void}>({
 isolatedRateBudgets:[async({},use,info)=>{
  resetCiRateBudgets(JSON.parse(readFileSync('.ci-connected.json','utf8')),info.config.workers);
  await use();
 },{auto:true}],
});
export {expect,type Page};

// APIRequestContext shares the browser's cookies but does not run the page's API client.
// An untouched page can still make the public, pre-login checks in the component journey.
export async function call(page:Page,path:string,data?:unknown,method=data?'POST':'GET',expectedAccount?:string){
 const headers:Record<string,string>={Origin:'http://localhost:3000','X-Requested-With':'getlancer'};
 if(page.url()!=='about:blank'){
  const tab=await page.evaluate(()=>sessionStorage.getItem('getlancer.tab')??'');
  expect(tab).toMatch(/^[0-9a-f]{32}$/);
  headers['X-GetLancer-Tab']=tab;
 }
 if(expectedAccount)headers['X-GetLancer-Account']=expectedAccount;
 return page.request.fetch('/api/v1'+path,{method,data,headers});
}
