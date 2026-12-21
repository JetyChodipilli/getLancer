import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ciV1Totp} from '../../scripts/ci-v1-fixture.mjs';
import {readEnvironment} from '../../scripts/local-config.mjs';
import {call,test,expect,type Page} from './test';

async function login(page:Page,actor:'client'|'builder'|'admin'){
 assert.equal(process.env.CI,'true');
 const fixture=JSON.parse(readFileSync('.ci-connected.json','utf8'));
 assert.equal(fixture.project,process.env.COMPOSE_PROJECT_NAME);
 assert.match(fixture.project,/^getlancer-ci-[0-9]+$/);
 const env=actor==='admin'?readEnvironment(new URL('../../.env',import.meta.url)) as Record<string,string>:undefined;
 if(env)assert.equal(env.ADMIN_EMAIL,'ci-admin@example.test');
 const account=env?{email:env.ADMIN_EMAIL,password:env.ADMIN_BOOTSTRAP_PASSWORD}:fixture.accounts['ci-'+actor+'@example.test'];
 await page.goto('/login');
 await page.getByLabel('Email address',{exact:true}).fill(account.email);
 await page.getByLabel('Password',{exact:true}).fill(account.password);
 await page.getByRole('button',{name:'Log in',exact:true}).click();
 if(env){
  await page.getByLabel('Authenticator code',{exact:true}).fill(ciV1Totp(env.ADMIN_TOTP_SECRET));
  await page.getByRole('button',{name:'Verify and log in',exact:true}).click();
 }
 await expect(page).toHaveURL(/\/workspace$/);
 await expect(page.getByRole('tab',{name:'Profile',exact:true})).toBeVisible();
}

async function identity(page:Page){
 const response=await call(page,'/me');
 expect(response.status()).toBe(200);
 return await response.json() as {id:string;email:string;roles:string[]};
}

test('two tabs keep independent component saves and reject stale account assertions',async({page,context})=>{
 const other=await context.newPage(),slug='portfolio-card',savePath='/components/'+slug+'/save';
 const saved=async(tab:Page)=>{
  const response=await call(tab,'/me/saved-components');
  expect(response.status()).toBe(200);
  return (await response.json()).items.some((item:{slug:string})=>item.slug===slug);
 };
 try{
  await login(page,'client');
  const client=await identity(page);
  expect((await call(page,savePath,{})).status()).toBe(200);
  await page.goto('/saved/components');
  const card=page.getByRole('link',{name:'Portfolio project card',exact:true});
  await expect(card).toBeVisible();

  await login(other,'builder');
  const builder=await identity(other);
  expect(builder.id).not.toBe(client.id);
  expect((await call(other,savePath,{})).status()).toBe(200);
  // A stale actor assertion must be rejected even though this tab has valid credentials.
  expect((await call(other,savePath,undefined,'DELETE',client.id)).status()).toBe(401);
  expect(await saved(other)).toBe(true);

  await page.getByRole('button',{name:'Remove Portfolio project card',exact:true}).click();
  await expect(card).toHaveCount(0);
  expect(await saved(page)).toBe(false);
  expect(await saved(other)).toBe(true);
  await page.goto('/components/'+slug);
  await page.getByRole('button',{name:'Save component',exact:true}).click();
  await expect(page.getByRole('button',{name:'Saved component',exact:true})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Saved component',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save component',exact:true})).toBeEnabled();
  expect(await saved(page)).toBe(false);
  expect(await saved(other)).toBe(true);
 }finally{await other.close();}
});

test('admin MFA, refresh and logout preserve the regular account in a sibling tab',async({page,context})=>{
 const admin=await context.newPage();
 try{
  await login(page,'client');
  const client=await identity(page);
  expect(client.email).toBe('ci-client@example.test');
  expect(client.roles).not.toContain('ADMIN');
  await login(admin,'admin');
  await Promise.all([page.reload(),admin.reload()]);
  expect((await identity(page)).id).toBe(client.id);
  const administrator=await identity(admin);
  expect(administrator.email).toBe('ci-admin@example.test');
  expect(administrator.roles).toContain('ADMIN');
  expect((await call(page,'/admin/dashboard?weeks=4')).status()).toBe(403);
  expect((await call(admin,'/admin/dashboard?weeks=4')).status()).toBe(200);

  // A window with an opener receives a copy of the source sessionStorage.
  const [opened] = await Promise.all([
   context.waitForEvent('page'),
   admin.evaluate(() => { window.open('/workspace','_blank'); }),
  ]);
  try {
   await expect(opened.getByRole('link',{name:'Log in',exact:true}).first()).toBeVisible();
   expect((await call(opened,'/me')).status()).toBe(401);
  } finally { await opened.close(); }

  await page.getByRole('button',{name:/^Account menu for /}).click();
  await expect(page.getByRole('menu').getByText(client.email,{exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await admin.getByRole('button',{name:/^Account menu for /}).click();
  await expect(admin.getByRole('menu').getByText(administrator.email,{exact:true})).toBeVisible();
  await admin.getByRole('menuitem',{name:'Log out',exact:true}).click();
  await expect(admin).toHaveURL('http://localhost:3000/');
  expect((await call(admin,'/me')).status()).toBe(401);
  await page.reload();
  await expect(page.getByRole('tab',{name:'Profile',exact:true})).toBeVisible();
  expect((await identity(page)).id).toBe(client.id);
 }finally{await admin.close();}
});
