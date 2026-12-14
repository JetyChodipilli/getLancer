import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';

const operator='44444444-4444-4444-8444-444444444444';
const accountId='22222222-2222-4222-8222-222222222222';
const createdAt='2026-10-01T12:34:56.000Z';
const actor={id:operator,roles:['ADMIN'],email:'operator@example.test',displayName:'Operator',emailVerified:true};

function response(items:unknown[],page=0,hasMore=false){
 return {items,page,size:20,hasMore,totalItems:items.length,totalPages:hasMore?2:1};
}

test('control center opens relevant history and keeps loaded audit filters when switching services',async({page})=>{
 const accountDecision={id:'account-decision',target_type:'ACCOUNT',target_id:accountId,action:'restore',reason:'Restore after the account review.',created_at:createdAt};
 const reportDecision={id:'report-decision',target_type:'REPORT',target_id:operator,action:'resolve',reason:'Resolved an unrelated report.',created_at:createdAt};
 await page.route('**/api/v1/**',route=>{
  const {pathname,searchParams}=new URL(route.request().url());
  if(pathname==='/api/v1/me')return route.fulfill({json:actor});
  if(pathname==='/api/v1/admin/metrics')return route.fulfill({json:{weekly:[],failedEmails:0}});
  if(pathname==='/api/v1/admin/audit'){
   const next=searchParams.get('page')==='1';
   return route.fulfill({json:next?response([accountDecision],1):response([reportDecision],0,true)});
  }
  return route.fulfill({json:response([])});
 });
 await page.goto('/workspace?tab=admin#admin-accounts',{waitUntil:'domcontentloaded'});
 const controls=page.getByRole('region',{name:'Control center'});
 const caseType=controls.getByLabel('Case type',{exact:true});
 const target=controls.getByLabel('Target ID',{exact:true});
 const title=controls.getByRole('heading',{name:'Moderation history',exact:true});
 await expect(controls.getByText('Administrator account with recent MFA')).toBeVisible();
 await controls.getByRole('button',{name:'View decision history',exact:true}).click();
 await expect(title).toBeFocused();
 await expect(caseType).toHaveValue('ACCOUNT');
 await expect(controls.getByText(reportDecision.reason)).toHaveCount(0);
 await controls.getByRole('button',{name:'Load more moderation history',exact:true}).click();
 await expect(controls.getByText(accountDecision.reason)).toBeVisible();
 await expect(controls.locator('time')).toHaveAttribute('datetime',createdAt);
 await target.fill(accountId.slice(-12));
 await controls.getByRole('tab',{name:'Payments',exact:true}).click();
 await expect(controls.getByText(/Razorpay determines provider payment/)).toBeVisible();
 await controls.getByRole('tab',{name:'Moderation',exact:true}).click();
 await expect(caseType).toHaveValue('ACCOUNT');
 await expect(target).toHaveValue(accountId.slice(-12));
 await expect(controls.getByText(accountDecision.reason)).toBeVisible();
 await controls.getByRole('button',{name:'Clear filters',exact:true}).click();
 await expect(controls.getByText(reportDecision.reason)).toBeVisible();
});

test('analytics separates its date window from current supply and gives rate denominators',async({page})=>{
 const metrics={
  weekly:[{week:createdAt,qualified:10,hires:2,completed:1}],
  failedEmails:0,
  marketplace:{
   window:{days:30,from:'2026-09-01T00:00:00.000Z',to:'2026-10-01T00:00:00.000Z',responseMaturityHours:48},
   supply:{approvedBuilders:5,activePublicShowcases:8},
   outcomes:{qualifiedInquiries:10,confirmedHires:2,inquiryToHirePercent:20,responseEligibleInquiries:6,respondedEligibleInquiries:3,responseRatePercent:50},
   slots:{},portfolioCohorts:[],search:{},safety:{bySeverity:[],byReason:[]},
  },
 };
 await page.route('**/api/v1/**',route=>{
  const pathname=new URL(route.request().url()).pathname;
  if(pathname==='/api/v1/me')return route.fulfill({json:actor});
  if(pathname==='/api/v1/admin/metrics')return route.fulfill({json:metrics});
  return route.fulfill({json:response([])});
 });
 await page.goto('/workspace?tab=admin#operator-metrics-title',{waitUntil:'domcontentloaded'});
 const analytics=page.getByRole('tabpanel',{name:'Analytics',exact:true});
 await expect(analytics.getByText(/Current supply snapshot.*30 days/)).toBeVisible();
 await expect(analytics.locator('time').first()).toHaveAttribute('datetime',metrics.marketplace.window.from);
 await expect(analytics.getByText('3 of 6 inquiries at least 48 hours old')).toBeVisible();
 await expect(analytics.getByText('2 of 10 qualified inquiries led to a client-confirmed hire')).toBeVisible();
 await expect(analytics.getByText(/Last 12 weeks, grouped by the week/)).toBeVisible();
});

test('education release review filters loaded records and displays their recorded review reasons',async({page})=>{
 const seed=JSON.parse(readFileSync('backend/src/main/resources/catalog/education.json','utf8'))[0].release;
 const pending={...seed,status:'PENDING',snapshot:{...seed.snapshot,title:'Pending learning release'}};
 const reason='The original package and rights records match the frozen release.';
 const approved={...seed,id:accountId,status:'APPROVED',reviewReason:reason,snapshot:{...seed.snapshot,title:'Approved learning release'}};
 await page.route('**/api/v1/me',route=>route.fulfill({json:actor}));
 await page.route('**/api/v1/admin/education-releases**',route=>{
  expect(route.request().headers()['x-getlancer-account']).toBe(operator);
  return route.fulfill({json:response([pending,approved])});
 });
 await page.goto('/admin/education',{waitUntil:'domcontentloaded'});
 const filter=page.getByLabel('Release status',{exact:true});
 await filter.selectOption('APPROVED');
 await expect(page.getByRole('heading',{name:approved.snapshot.title,exact:true})).toBeVisible();
 await expect(page.getByText('Private review reason: '+reason,{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:pending.snapshot.title,exact:true})).toHaveCount(0);
 await filter.selectOption('SUSPENDED');
 await expect(page.getByRole('heading',{name:'No loaded releases match this status.',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Clear status filter',exact:true}).click();
 await expect(page.getByRole('heading',{name:pending.snapshot.title,exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'Back to Publishing tools',exact:true})).toHaveAttribute('href','/workspace?tab=admin#admin-education');
});
