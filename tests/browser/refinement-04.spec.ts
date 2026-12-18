import {expect, test} from '@playwright/test';

test('template buyers can review the release and return to purchases with Back', async ({page}) => {
  await page.goto('/templates/sample-approval-portal');
  const summary = page.getByRole('complementary', {name: 'Purchase summary'});
  await expect(summary).toHaveCSS('border-radius', '20px', {timeout: 15_000});
  await expect(summary.getByRole('heading', {name: '₹4,900.00'})).toBeVisible();
  await expect(summary.getByRole('link', {name: 'One commercial end product'})).toHaveAttribute('href', '#template-license');
  await expect(summary).toContainText('1.0.0');
  await expect(summary).toContainText('REACT · Sample package');
  await expect(summary.getByRole('link', {name: 'Your purchase history'})).toHaveAttribute('href', '/preview/templates?tab=purchases');
  if ((page.viewportSize()?.width ?? 0) <= 760) {
    const [card, detail] = await Promise.all([summary.boundingBox(), page.getByRole('heading', {name: 'What you’re starting with'}).boundingBox()]);
    expect(card!.y + card!.height).toBeLessThan(detail!.y);
  }

  await summary.getByRole('link', {name: 'Your purchase history'}).click();
  await expect(page.getByRole('heading', {name: 'Purchased source'})).toBeVisible({timeout: 15_000});
  await page.getByRole('tab', {name: 'Your releases'}).click();
  await expect(page.getByRole('heading', {name: 'Release history'})).toBeVisible();
  await expect(page.getByText('Current public release', {exact: true})).toBeVisible();
  await expect(page.getByText('Release notes and package details', {exact: true})).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/preview\/templates\?tab=purchases$/);
  await expect(page.getByRole('tab', {name: 'Purchases', selected: true})).toBeVisible();
});

test('purchase receipts expose provider references while download remains entitlement-gated', async ({page}) => {
  const purchases = [
    {id:'held-source', title:'Source under review', status:'DISPUTED', orderId:'order_held', paymentId:'pay_held', downloadAvailable:true, dispute:{status:'OPEN',reason:'The buyer reported a missing file.'}},
    {id:'ready-source', title:'Reviewed source', status:'CAPTURED', orderId:'order_ready', paymentId:'pay_ready', downloadAvailable:true},
  ].map(purchase => ({
    ...purchase, version:'1.2.0', currency:'INR', mode:'live', amountMinor:42000,
    refundedMinor:0, sha256:'a'.repeat(64), licenseTerms:'Original license terms.',
  }));
  const list = (items: typeof purchases | []) => ({items, page:0, size:12, hasMore:false, totalItems:items.length, totalPages:1});
  await page.route('**/api/v1/**', async route => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/v1/me':
        return route.fulfill({json:{id:'20000000-0000-4000-8000-000000000003',roles:['CLIENT']}});
      case '/api/v1/me/templates':
        return route.fulfill({json:list([])});
      case '/api/v1/me/template-purchases':
        return route.fulfill({json:list(purchases)});
      default:
        return route.fulfill({status:404,json:{error:{code:'NOT_FOUND',message:'Fixture not found.'}}});
    }
  });

  await page.goto('/workspace/templates?tab=purchases');
  const held = page.getByTestId('template-purchase').filter({hasText:'Source under review'});
  const ready = page.getByTestId('template-purchase').filter({hasText:'Reviewed source'});
  await expect(held.getByText('Source access is on hold while the concern is reviewed.')).toBeVisible({timeout: 15_000});
  await expect(held.getByRole('button', {name:'Download purchased source'})).toBeDisabled();
  await expect(held.getByRole('button', {name:'Refresh provider status'})).toBeEnabled();
  await expect(ready.getByRole('button', {name:'Download purchased source'})).toBeEnabled();
  await ready.getByText('Purchase receipt and payment references', {exact:true}).click();
  await expect(ready.getByText('order_ready', {exact:true})).toBeVisible();
  await expect(ready.getByText('pay_ready', {exact:true})).toBeVisible();
});
