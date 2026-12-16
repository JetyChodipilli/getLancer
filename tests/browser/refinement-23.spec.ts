import {expect, test} from '@playwright/test';

test('the compact footer names the same tools and reaches specific policy sections', async ({page}) => {
  await page.goto('/how-it-works');
  const footer = page.getByRole('contentinfo');
  const workspace = footer.getByRole('navigation', {name: 'Workspace', exact: true});
  await expect(workspace.getByRole('link', {name: 'Personal workspace', exact: true})).toHaveAttribute('href', '/preview/workspace');
  await expect(workspace.getByRole('link', {name: 'Business hiring', exact: true})).toHaveAttribute('href', '/preview/business');
  await expect(workspace.locator('a[href="/preview/business"]')).toHaveCount(1);

  const help = footer.getByRole('navigation', {name: 'Help & policies', exact: true});
  await expect(help.getByRole('link', {name: 'Report a concern', exact: true})).toHaveAttribute('href', '/report');
  await help.getByRole('link', {name: 'Privacy policy', exact: true}).click();
  await expect(page).toHaveURL(/\/policies#privacy$/);
  await expect(page.getByRole('heading', {name: 'Privacy', exact: true})).toBeInViewport();
  const contents = page.getByRole('navigation', {name: 'On this page', exact: true});
  await expect(contents.getByRole('link')).toHaveCount(9);
  await contents.getByRole('link', {name: 'Reports and appeals', exact: true}).click();
  await expect(page).toHaveURL(/\/policies#reports$/);
  await expect(page.getByRole('heading', {name: 'Reports and appeals', exact: true})).toBeInViewport();
});

test('Help connects each task to the corresponding workspace or policy', async ({page}) => {
  await page.goto('/how-it-works');
  const main = page.getByRole('main');
  await expect(main.getByRole('link', {name: 'Publishing slots', exact: true})).toHaveAttribute('href', '/preview/slots');
  await expect(main.getByRole('link', {name: 'Hosted frontend demos', exact: true})).toHaveAttribute('href', '/preview/hosting');
  await expect(main.getByRole('link', {name: 'Open Delivery & payments', exact: true})).toHaveAttribute('href', '/preview/delivery');
  await expect(main.getByRole('link', {name: 'Report a concern', exact: true})).toHaveAttribute('href', '/report');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await main.getByRole('link', {name: 'Agreements and payment policies', exact: true}).click();
  await expect(page).toHaveURL(/\/policies#terms$/);
  await expect(page.getByRole('heading', {name: 'Project agreements and payments', exact: true})).toBeInViewport();
});

test('direct policy links reach their streamed section and retain native section history', async ({page}) => {
  await page.goto('/policies#privacy');
  await expect(page.getByRole('heading', {name: 'Privacy', exact: true})).toBeInViewport();
  const contents = page.getByRole('navigation', {name: 'On this page', exact: true});
  await contents.getByRole('link', {name: 'Reports and appeals', exact: true}).click();
  await expect(page).toHaveURL(/\/policies#reports$/);
  await expect(page.getByRole('heading', {name: 'Reports and appeals', exact: true})).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL(/\/policies#privacy$/);
  await expect(page.getByRole('heading', {name: 'Privacy', exact: true})).toBeInViewport();
  await page.goForward();
  await expect(page).toHaveURL(/\/policies#reports$/);
  await expect(page.getByRole('heading', {name: 'Reports and appeals', exact: true})).toBeInViewport();
});
