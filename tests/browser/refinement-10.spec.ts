import {expect, test} from '@playwright/test';

test('component tabs keep setup and licence beside the source actions', async ({page}) => {
  await page.goto('/components/quiet-sign-in', {waitUntil: 'domcontentloaded'});

  const source = page.getByRole('region', {name: 'Source package'});
  await expect(source).toContainText('HTML / CSS / JavaScript');
  await expect(source).toContainText('No package install');
  await expect(source).toContainText('MIT');
  await expect(source.getByRole('button', {name: 'Download source'}))
    .toHaveAccessibleDescription('Extract the free ZIP and open index.html.');

  const sandbox = page.getByRole('region', {name: 'Interactive sandbox'});
  await expect(sandbox).toContainText('Browser sandbox');
  await expect(sandbox.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts allow-forms');
  await expect(sandbox.locator('iframe')).toHaveAttribute('referrerpolicy', 'no-referrer');

  await expect(source.getByRole('button', {name: 'Save component'})).toBeEnabled({timeout: 20_000});
  await page.getByRole('tab', {name: 'Source', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Copy file', exact: true}))
    .toHaveAccessibleDescription(/HTML \/ CSS \/ JavaScript · MIT licence · Open index\.html directly in a browser/);
  await page.getByRole('tab', {name: 'Setup & licence', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'MIT licence', exact: true})).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
});

test('native framework downloads show the selected version and build requirements', async ({page}) => {
  await page.goto('/components/frameworks', {waitUntil: 'domcontentloaded'});
  const packageSummary = page.getByRole('region', {name: 'Framework source package'});
  await expect(packageSummary).toContainText('@vue/compiler-sfc');

  const angular = page.getByRole('button', {name: /Angular.*Release checklist/});
  await expect(async () => {
    await angular.click();
    await expect(angular).toHaveAttribute('aria-pressed', 'true', {timeout: 1000});
  }).toPass({timeout: 20_000});
  await expect(packageSummary).toContainText('Angular');
  await expect(packageSummary).toContainText('@angular/compiler-cli');
  await expect(packageSummary).toContainText('Node 24.22.3 or later 24.x and npm');
  await expect(packageSummary).toContainText('MIT for original source');
  await expect(packageSummary.getByRole('link', {name: 'Download Angular source'}))
    .toHaveAccessibleDescription(/editable source and its lockfile/);
  await expect(page.locator('.framework-stage iframe')).toHaveAttribute('sandbox', 'allow-scripts');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
});
