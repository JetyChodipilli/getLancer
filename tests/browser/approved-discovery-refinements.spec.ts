import {test,expect} from '@playwright/test';

test('search result cards have a single project link and keep location on return',async({page})=>{
  await page.goto('/?q=Stockroom&sort=updated#project-collection');
  const collection=page.getByRole('region',{name:'Explore the collection'});
  const project=collection.getByRole('article').filter({has:page.getByRole('heading',{name:'Stockroom',exact:true})});
  const projectLinks=project.locator('a[href^="/products/"]');
  await expect(projectLinks).toHaveCount(1);
  await projectLinks.click();
  const back=page.getByRole('link',{name:'Back to results'});
  await expect(back).toHaveAttribute('href','/?q=Stockroom&sort=updated#project-collection');
  await back.click();
  await expect(page).toHaveURL(/\/\?q=Stockroom&sort=updated#project-collection$/);
  await expect(collection).toBeInViewport();
});

test('saved-project removal restores keyboard focus and announces acknowledgement',async({page})=>{
  let saved=[
    {id:'saved-one',available:true,slug:'first',title:'First saved project',summary:'First project evidence'},
    {id:'saved-two',available:true,slug:'second',title:'Second saved project',summary:'Second project evidence'},
  ];
  await page.route('**/api/v1/me',route=>route.fulfill({json:{id:'fixture-user',displayName:'Fixture User',roles:['CLIENT'],emailVerified:true}}));
  await page.route('**/api/v1/me/saved-products?*',route=>route.fulfill({json:{items:saved,page:0,size:12,hasMore:false}}));
  await page.route('**/api/v1/products/*/save',route=>{
    const id=new URL(route.request().url()).pathname.split('/').at(-2);
    saved=saved.filter(item=>item.id!==id);
    return route.fulfill({json:{saved:false}});
  });
  await page.goto('/saved');
  const first=page.getByRole('button',{name:'Remove First saved project'});
  const second=page.getByRole('button',{name:'Remove Second saved project'});
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(second).toBeFocused();
  await expect(page.getByRole('status').filter({hasText:'Removed First saved project from saved projects.'})).toHaveCount(1);
  await expect(second).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Your next idea could be here.'})).toBeFocused();
  await expect(page.getByRole('status').filter({hasText:'Removed Second saved project from saved projects.'})).toHaveCount(1);
});

test('signup and expired links offer the correct account recovery',async({page})=>{
  await page.route('**/api/v1/auth/providers',route=>route.fulfill({json:{google:false,github:false}}));
  await page.route('**/api/v1/auth/signup',route=>route.fulfill({json:{message:'Check your inbox.'}}));
  await page.route('**/api/v1/auth/confirmation',route=>route.fulfill({status:410,json:{error:{code:'TOKEN_EXPIRED',message:'This confirmation link has expired.'}}}));
  await page.goto('/signup');
  await page.getByPlaceholder('Your name',{exact:true}).fill('Fixture User');
  await page.getByPlaceholder('you@example.com',{exact:true}).fill('fixture@example.test');
  await page.getByPlaceholder('Enter your password',{exact:true}).fill('Fixture-passphrase-123');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Check your inbox',exact:true})).toBeFocused();
  await expect(page.getByRole('link',{name:'Log in to resend verification',exact:true})).toHaveAttribute('href','/login');

  await page.goto('/confirm#token=expired-fixture-token');
  await expect(page.getByRole('heading',{name:'Get a fresh link',exact:true})).toBeVisible();
  await expect(page).toHaveURL(/\/confirm$/);
  await page.getByRole('link',{name:'Request a new password reset',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Reset your password',exact:true})).toBeVisible();
});
