import {expect,test,type Page} from '@playwright/test';

async function account(page:Page,emailVerified:boolean,approvalStatus:string){
 const id='refinement-14-account';
 const profile={display_name:'Account fixture',approval_status:approvalStatus};
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/v1/me')return route.fulfill({json:{id,email:'builder@example.test',emailVerified,roles:['DEVELOPER'],profile}});
  if(path==='/api/v1/auth/providers')return route.fulfill({json:{google:false,github:false}});
  if(path==='/api/v1/auth/login')return route.fulfill({json:{id}});
  if(path==='/api/v1/auth/resend-verification')return route.fulfill({json:{message:'Verification email requested.'}});
  if(path==='/api/v1/developer/analytics')return route.fulfill({json:{}});
  return route.fulfill({json:{items:[],page:0,size:12,hasMore:false,totalItems:0}});
 });
}

test('account explains email verification and resends from the current account',async({page})=>{
 await account(page,false,'PROFILE_PENDING');
 await page.goto('/workspace?tab=account',{waitUntil:'domcontentloaded'});
 const note=page.getByRole('region',{name:'Verify your email',exact:true});
 await expect(note).toBeVisible({timeout:15_000});
 await expect(page.getByRole('button',{name:'Download my account data',exact:true})).toBeDisabled();
 await expect(page.getByRole('heading',{name:'Builder profile under review',exact:true})).toHaveCount(0);
 const resend=page.waitForRequest(request=>new URL(request.url()).pathname==='/api/v1/auth/resend-verification');
 await note.getByRole('button',{name:'Send another verification email',exact:true}).click();
 expect((await resend).headers()['x-getlancer-account']).toBe('refinement-14-account');
 await expect(page.getByText('Verification email requested. Check your inbox and spam folder.',{exact:true})).toBeVisible();
});

for(const [status,heading] of [
 ['PROFILE_PENDING','Builder profile under review'],
 ['SUSPENDED','Builder publishing is restricted'],
] as const)test('verified account distinguishes '+status,async({page})=>{
 await account(page,true,status);
 await page.goto('/workspace?tab=account',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('region',{name:heading,exact:true})).toBeVisible({timeout:15_000});
 await expect(page.getByRole('button',{name:'Download my account data',exact:true})).toBeEnabled();
 await expect(page.getByRole('link',{name:'Open profile and photo',exact:true})).toHaveAttribute('href','/workspace?tab=profile');
});

test('confirmation gives a verified outcome and sign-in accepts the exact account destination',async({page})=>{
 await account(page,true,'APPROVED');
 await page.route('**/api/v1/auth/confirmation',route=>route.fulfill({json:{kind:'EMAIL_VERIFICATION',used:false}}));
 await page.route('**/api/v1/auth/confirm',route=>route.fulfill({json:{ok:true}}));
 await page.goto('/confirm#token=sample-verification',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:'Confirm your email',exact:true})).toBeVisible({timeout:15_000});
 await expect(page).toHaveURL(/\/confirm$/);
 await page.getByRole('button',{name:'Confirm',exact:true}).click();
 const outcome=page.getByRole('status').filter({hasText:'Your email is verified.'});
 await expect(outcome).toBeFocused();
 await expect(page.getByRole('link',{name:'Continue to your workspace',exact:true})).toHaveAttribute('href','/workspace');

 const signInReady=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/auth/providers'&&response.ok());
 await page.goto('/login?next=%2Fworkspace%3Ftab%3Daccount',{waitUntil:'domcontentloaded'});
 await signInReady;
 await page.getByLabel('Email address',{exact:true}).fill('builder@example.test');
 await page.locator('input[autocomplete="current-password"]').fill('sample-password-123');
 await page.getByRole('button',{name:'Log in',exact:true}).click();
 await expect(page).toHaveURL(/\/workspace\?tab=account$/);
});

test('an expired verification step offers recovery for the same account task',async({page})=>{
 await page.route('**/api/v1/auth/confirmation',route=>route.fulfill({json:{kind:'EMAIL_VERIFICATION',used:false}}));
 await page.route('**/api/v1/auth/confirm',route=>route.fulfill({
  status:410,json:{error:{code:'TOKEN_EXPIRED',message:'This link expired.'}},
 }));
 await page.goto('/confirm#token=sample-expired-verification',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Confirm',exact:true}).click();
 const error=page.getByRole('alert').filter({hasText:'This link expired.'});
 await expect(error).toBeFocused();
 await expect(page.getByRole('link',{name:'Log in to resend verification',exact:true})).toHaveAttribute('href','/login?next=%2Fworkspace%3Ftab%3Daccount');
});
