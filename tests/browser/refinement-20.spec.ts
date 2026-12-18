import {expect, test, type Page} from '@playwright/test';

const owner='11111111-1111-4111-8111-111111111111';
const actualReply='22222222-2222-4222-8222-222222222222';
const returned='33333333-3333-4333-8333-333333333333';
const first=(items: unknown[]=[], hasMore=false)=>({items,hasMore,page:0,size:20});
const reply={
 id:actualReply, projectTitle:'Private approval portal', clientName:'A sample client',
 description:'The client wants to review each queued request.', status:'INQUIRY_RECEIVED',
 budgetBand:'UNSURE', timelineBand:'FLEXIBLE', clientEmail:'client@example.test',
};
const draft={
 id:returned, slug:'returned-inventory', title:'Returned inventory draft', category:'Inventory',
 description:'An original project with a reviewer request.', summary:'Inventory for a small business.',
 technology:'React', projectType:'SAAS', builder:'Fixture builder', builderSlug:'fixture-builder',
 availability:'AVAILABLE_NOW', contribution:'Built the inventory work queue.', visibility:'PUBLIC',
 approvalStatus:'CHANGES_REQUESTED', lifecycleStatus:'DRAFT', updatedAt:'2026-10-20T04:00:00Z',
};

async function fixture(page:Page,{profile='APPROVED',authority=true}:{profile?:string;authority?:boolean}={}){
 await page.route('**/api/v1/**',route=>{
  const {pathname,searchParams}=new URL(route.request().url());
  const path=pathname.slice('/api/v1'.length);
  if(path==='/me')return route.fulfill({json:{
   id:owner,displayName:'Fixture builder',email:'builder@example.test',emailVerified:true,
   roles:['DEVELOPER'],profile:{approval_status:profile,display_name:'Fixture builder'},
  }});
  if(path==='/developer/analytics')return route.fulfill({json:{qualifiedInquiries:1}});
  if(path==='/developer/products'){
   expect(route.request().headers()['x-getlancer-account']).toBe(owner);
   if(searchParams.get('approvalStatus')==='CHANGES_REQUESTED'){
    expect(searchParams.get('lifecycleStatus')).toBe('DRAFT');
    expect(searchParams.get('size')).toBe('1');
    return route.fulfill({json:first([draft])});
   }
   return route.fulfill({json:{...first(),totalOwned:profile==='APPROVED'?1:0,activeCount:0}});
  }
  if(path==='/developer/inquiries'){
   expect(route.request().headers()['x-getlancer-account']).toBe(owner);
   if(searchParams.get('status')==='INQUIRY_RECEIVED'){
    if(!authority)return route.fulfill({status:401,json:{error:{code:'ACCOUNT_CHANGED',message:'Your account changed.'}}});
    return route.fulfill({json:first([reply])});
   }
   return route.fulfill({json:first([],profile==='APPROVED')});
  }
  return route.fulfill({json:first()});
 });
 await page.goto('/workspace?tab=showcases',{waitUntil:'domcontentloaded'});
}

test('workspace priority actions open the returned draft and focus the exact unanswered inquiry',async({page})=>{
 await fixture(page);
 const draftTask=page.getByRole('region',{name:'Showcase changes requested',exact:true});
 const inquiryTask=page.getByRole('region',{name:'An inquiry is waiting for your reply',exact:true});
 await expect(draftTask).toContainText(draft.title,{timeout:15_000});
 await expect(inquiryTask).toContainText(reply.projectTitle);
 await draftTask.getByRole('button',{name:'Edit showcase',exact:true}).click();
 const editor=page.getByRole('dialog',{name:'Edit showcase',exact:true});
 await expect(editor.getByLabel('Title',{exact:true})).toHaveValue(draft.title);
 await editor.getByRole('button',{name:'Close',exact:true}).click();
 await expect(draftTask.getByRole('button',{name:'Edit showcase',exact:true})).toBeFocused();

 await inquiryTask.getByRole('button',{name:'View inquiries',exact:true}).click();
 await expect(page.getByRole('tab',{name:'Inquiries (1)',exact:true})).toHaveAttribute('aria-selected','true');
 const target=page.locator('#workspace-inquiry-'+actualReply);
 await expect(target).toBeFocused();
 await expect(target).toContainText(reply.projectTitle);
 await expect(target.getByRole('button',{name:'Mark responded',exact:true})).toBeEnabled();
 await expect(page.getByRole('form',{name:'Filter qualified inquiries',exact:true}).getByLabel('Status',{exact:true})).toHaveValue('INQUIRY_RECEIVED');
});

test('returned builder profile task opens the actual profile editing section',async({page})=>{
 await fixture(page,{profile:'CHANGES_REQUESTED'});
 const task=page.getByRole('region',{name:'Builder profile changes requested',exact:true});
 await expect(task).toBeVisible({timeout:15_000});
 await task.getByRole('button',{name:'Open builder profile',exact:true}).click();
 await expect(page.getByRole('tab',{name:'Profile',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#workspace-builder-profile')).toBeFocused();
 await expect(page.locator('#workspace-builder-profile').getByRole('heading',{name:'Your builder profile',exact:true})).toBeVisible();
});

test('a denied private task read clears task details after account handoff',async({page})=>{
 await fixture(page,{authority:false});
 await expect(page.getByRole('alert').filter({hasText:'Your account changed.'})).toBeVisible({timeout:15_000});
 await expect(page.getByRole('region',{name:'An inquiry is waiting for your reply',exact:true})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Showcase changes requested',exact:true})).toHaveCount(0);
 await expect(page.getByText(reply.projectTitle,{exact:true})).toHaveCount(0);
});
