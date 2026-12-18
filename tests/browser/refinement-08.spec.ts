import {expect,test} from '@playwright/test';

test('administration shows queue priority, age and links ahead of the trend on a phone',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/preview/admin',{waitUntil:'domcontentloaded'});
 const queue=page.getByRole('region',{name:'Needs attention'}),trend=page.getByRole('region',{name:'Weekly qualified inquiries'});
 await expect(queue).toBeVisible();
 await expect(queue.getByRole('link',{name:/Unresolved reports.*High priority/})).toBeVisible();
 await expect(queue.locator('time').first()).toBeVisible();
 await expect(trend).toBeVisible();
 await expect.poll(async()=>{
  const [queueBox,trendBox]=await Promise.all([queue.boundingBox(),trend.boundingBox()]);
  return queueBox!==null&&trendBox!==null&&queueBox.y<trendBox.y;
 },{message:'The queue should appear above the trend on a phone'}).toBe(true);
 await expect.poll(()=>queue.evaluate(node=>{
  const trend=node.ownerDocument.querySelector('.admin-trend');
  return !!trend&&Boolean(node.compareDocumentPosition(trend)&Node.DOCUMENT_POSITION_FOLLOWING);
 }),{message:'The queue should precede the trend in reading order'}).toBe(true);
});

test('report decision returns to its filtered queue and the case link opens recorded history',async({page})=>{
 const admin='44444444-4444-4444-8444-444444444444';
 const id='22222222-2222-4222-8222-222222222222';
 const reason='Reviewed evidence without restricting the project.';
 const time='2026-10-01T12:34:56.000Z';
 let status='OPEN',resolveCount=0;
 const reports=(items:unknown[])=>({page:0,size:50,hasMore:false,totalItems:items.length,totalPages:items.length?1:0,items});
 const report=()=>({id,severity:'HIGH',reason:'SPAM',detail:'Investigate the project description.',status,target_type:'PRODUCT',
  resolution:status==='RESOLVED'?reason:undefined,updated_at:time,enforcement_action:status==='RESOLVED'?'NONE':undefined});
 await page.route('**/api/v1/**',async route=>{
  const {pathname,searchParams}=new URL(route.request().url());
  if(pathname==='/api/v1/me')return route.fulfill({json:{id:admin,roles:['ADMIN'],email:'operator@example.test',displayName:'Operator',emailVerified:true,profile:{approval_status:'APPROVED'}}});
  if(pathname==='/api/v1/admin/reports/'+id+'/resolve'){
   expect(route.request().method()).toBe('POST');
   expect(route.request().headers()['x-getlancer-account']).toBe(admin);
   expect(route.request().postDataJSON()).toEqual({reason,targetAction:'NONE'});
   resolveCount++;
   status='RESOLVED';
   return route.fulfill({json:{ok:true}});
  }
  if(pathname==='/api/v1/admin/reports/'+id)return route.fulfill({json:{report:report(),target:{title:'Reported project',approvalStatus:'APPROVED'}}});
  if(pathname==='/api/v1/admin/reports'){
   const stage=searchParams.get('status');
   return route.fulfill({json:reports(!stage||stage===status||(stage==='UNRESOLVED'&&status!=='RESOLVED')?[report()]:[])});
  }
  if(pathname==='/api/v1/admin/metrics')return route.fulfill({json:{weekly:[],failedEmails:0}});
  return route.fulfill({json:reports([])});
 });
 await page.goto('/workspace?tab=admin&reportStage=OPEN&reportPriority=HIGH#moderation-report-triage',{waitUntil:'domcontentloaded'});
 const triage=page.locator('#moderation-report-triage');
 await expect(triage.getByLabel('Stage',{exact:true})).toHaveValue('OPEN');
 await expect(triage.getByLabel('Priority',{exact:true}).first()).toHaveValue('HIGH');
 await triage.getByRole('button',{name:'Review case',exact:true}).click();
 const decision=page.getByRole('dialog',{name:'Moderation decision'});
 await expect(decision.getByText('Reported project',{exact:true})).toBeVisible();
 const caseLink=page.url();
 expect(new URL(caseLink).searchParams.get('reportId')).toBe(id);
 await decision.getByLabel('Reason',{exact:true}).fill(reason);
 await decision.getByRole('button',{name:'Resolve',exact:true}).click();
 await expect(decision).toBeHidden();
 await expect(triage.getByRole('button',{name:'Review case',exact:true})).toHaveCount(0);
 await expect(triage.getByRole('heading',{name:'Report priority and triage',exact:true})).toBeFocused();
 await expect(triage.getByLabel('Stage',{exact:true})).toHaveValue('OPEN');
 await expect(triage.getByLabel('Priority',{exact:true})).toHaveValue('HIGH');
 expect(new URL(page.url()).searchParams.get('reportId')).toBeNull();
 expect(resolveCount).toBe(1);

 await page.goto(caseLink,{waitUntil:'domcontentloaded'});
 const history=page.getByRole('dialog',{name:'Report decision history'});
 await expect(history.getByText(reason,{exact:true})).toBeVisible();
 await expect(history.getByText('No restriction',{exact:true})).toBeVisible();
 await expect(history.locator('time')).toHaveAttribute('datetime',time);
 await expect(history.getByRole('button',{name:'Resolve',exact:true})).toHaveCount(0);
});
