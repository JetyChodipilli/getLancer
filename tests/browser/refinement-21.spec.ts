import {expect,test,type Page} from '@playwright/test';
import {createDeliveryPreview,type EngagementDetail,type PaymentSummary} from '../../lib/delivery';

function milestone(page:Page,title:string){
 return page.getByTestId('delivery-milestone').filter({has:page.getByRole('heading',{name:title,exact:true})});
}

test('buyer review and checkout describe what unlocks the next action and show provider receipts',async({page})=>{
 const preview=createDeliveryPreview();
 preview.proposalAction('preview-engagement','preview-proposal','send',true);
 preview.setSide('BUYER');
 preview.proposalAction('preview-engagement','preview-proposal','accept',true);
 const seed=preview.detail('preview-engagement');
 const design=seed.proposals[0].milestones[0];
 const date='2026-10-02T12:00:00Z';
 const delivery:EngagementDetail={...seed,id:'10000000-0000-4000-8000-000000000001',side:'BUYER',status:'ACTIVE',milestones:[
  {...design,id:'review',title:'Review the accessible menu',status:'SUBMITTED',deliveryNote:'The keyboard and pointer review is ready.'},
  {...design,id:'accepted',title:'Accepted documentation',status:'ACCEPTED'},
  {...design,id:'reconcile',title:'Confirm the existing order',status:'ACCEPTED'},
  {...design,id:'captured',title:'Captured training milestone',status:'ACCEPTED'},
 ]};
 const disputed:EngagementDetail={...delivery,id:'10000000-0000-4000-8000-000000000002',title:'Disputed handover',status:'DISPUTED',disputes:[
  {id:'handover-dispute',status:'OPEN',reason:'Clarify the agreed handover.',createdAt:date},
 ]};
 const payment:PaymentSummary={id:'receipt-for-provider-followup',milestoneId:'reconcile',status:'UNKNOWN',amountMinor:design.amountMinor,currency:'INR',refundedMinor:0,mode:'live'};
 const receipt:PaymentSummary={...payment,id:'receipt-for-training',milestoneId:'captured',status:'CAPTURED',orderId:'order_training',paymentId:'pay_training',transferStatus:'PENDING'};
 let writes=0;
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(route.request().method()!=='GET'){writes++;return route.fulfill({status:400,json:{error:{message:'Unexpected mutation'}}});}
  if(path==='/api/v1/me')return route.fulfill({json:{id:'buyer-fixture',email:'buyer@example.test',roles:['CLIENT'],emailVerified:true}});
  if(path==='/api/v1/engagements')return route.fulfill({json:{items:[delivery,disputed],page:0,hasMore:false,size:20}});
  if(path==='/api/v1/payments/config')return route.fulfill({json:{enabled:true,mode:'live'}});
  if(path.endsWith('/engagements/'+delivery.id))return route.fulfill({json:delivery});
  if(path.endsWith('/engagements/'+disputed.id))return route.fulfill({json:disputed});
  if(path.endsWith('/payments'))return route.fulfill({json:{items:[payment,receipt]}});
  return route.fulfill({json:{items:[]}});
 });
 await page.goto('/workspace/delivery',{waitUntil:'domcontentloaded'});
 await page.getByRole('tab',{name:'Milestones',exact:true}).click();
 const review=milestone(page,'Review the accessible menu');
 const accept=review.getByRole('button',{name:'Accept deliverable',exact:true});
 await expect(accept).toHaveAccessibleDescription('The buyer can accept the deliverable or request a revision. Acceptance is required before checkout.');
 await expect(review.getByRole('button',{name:'Pay with Razorpay',exact:true})).toHaveCount(0);
 await accept.click();
 const dialog=page.getByRole('dialog',{name:'Accept this deliverable?'});
 await expect(dialog.getByText(/No money moves until you explicitly pay/)).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(accept).toBeFocused();
 const ready=milestone(page,'Accepted documentation').getByRole('button',{name:'Pay with Razorpay',exact:true});
 await expect(ready).toBeEnabled();
 await expect(ready).toHaveAccessibleDescription(/seller’s linked payment account is ready/);
 const uncertain=milestone(page,'Confirm the existing order');
 const resume=uncertain.getByRole('button',{name:'Resume Razorpay checkout',exact:true});
 await expect(resume).toBeDisabled();
 await expect(resume).toHaveAccessibleDescription(/payment record ID to ask an operator to reconcile/);
 await expect(uncertain.getByText(payment.id,{exact:true})).toBeVisible();
 const recorded=milestone(page,'Captured training milestone').getByRole('region',{name:'Payment receipt',exact:true});
 await expect(recorded.getByText(receipt.id,{exact:true})).toBeVisible();
 await expect(recorded.getByText(receipt.paymentId!,{exact:true})).toBeVisible();
 await expect(recorded.getByText(/Capture does not confirm bank settlement/)).toBeVisible();
 await page.getByRole('tab',{name:'Activity',exact:true}).click();
 await expect(page.getByRole('button',{name:'Raise a dispute',exact:true})).toHaveAccessibleDescription(/An administrator reviews the concern/);
 await page.getByRole('combobox',{name:'Engagement',exact:true}).selectOption(disputed.id);
 await page.getByRole('tab',{name:'Milestones',exact:true}).click();
 await expect(page.getByRole('button',{name:/^(Pay with|Resume) Razorpay/})).toHaveCount(0);
 await page.getByRole('tab',{name:'Activity',exact:true}).click();
 await expect(page.getByText('Awaiting an administrator’s resolution.',{exact:true})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
 expect(writes).toBe(0);
});

test('proposal buyer and seller keep explicit consent before milestone work begins',async({page})=>{
 await page.goto('/preview/delivery',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Review and send proposal',exact:true}).click();
 const sendDialog=page.getByRole('dialog',{name:'Consent and send proposal'});
 const send=sendDialog.getByRole('button',{name:'Send proposal with consent',exact:true});
 await expect(send).toBeDisabled();
 await sendDialog.getByRole('checkbox').check();
 await send.click();
 await expect(sendDialog).toHaveCount(0);
 await expect(page.getByText('Awaiting the buyer’s explicit acceptance.',{exact:true})).toBeVisible();
 const preview=page.locator('.studio-preview');
 if(!await preview.evaluate(node=>(node as HTMLDetailsElement).open)){
  await preview.getByText('Interactive delivery preview',{exact:true}).click();
 }
 await preview.getByLabel('Preview actor',{exact:true}).selectOption('BUYER');
 await page.getByRole('button',{name:'Review and accept proposal',exact:true}).click();
 const accept=page.getByRole('dialog').getByRole('button',{name:'Accept proposal and consent',exact:true});
 await expect(accept).toBeDisabled();
});
