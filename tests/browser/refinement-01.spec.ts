import {expect, test} from '@playwright/test';

test('@cross-browser workspace navigation restores the active tool after Back', async ({page, hasTouch}) => {
  await page.goto('/preview/teams?tab=leads');
  const navigation = page.getByRole('navigation', {name: 'Workspace navigation'});
  const teams = navigation.getByRole('button', {name: 'Teams', exact: true});
  const current = navigation.locator('#workspace-current-tool');
  const mainMenu = page.getByRole('button', {name: 'Open navigation menu', exact: true});
  const findTool = page.getByRole('button', {name: 'Find a tool', exact: true});
  const searchPanel = page.getByRole('region', {name: 'Find a workspace tool'});
  const input = searchPanel.getByRole('searchbox', {name: 'Search workspace tools'});

  await expect(page.getByRole('tab', {name: 'Leads', selected: true})).toBeVisible();
  await expect(teams).toHaveAttribute('aria-current', 'location');
  await expect(teams).toHaveAccessibleDescription('Client leads');
  await expect(current).toBeVisible();
  await expect(current).toHaveText('Client leads');

  await mainMenu.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(mainMenu).toBeFocused();
  if (hasTouch) await teams.tap();
  else await teams.press('ArrowDown');
  const teamMenu = navigation.getByRole('region', {name: 'Teams tools'});
  await expect(teamMenu.getByRole('link', {name: 'Client leads'})).toHaveAttribute('aria-current', 'page');
  await expect(teamMenu.getByRole('link', {name: 'Teams overview'})).not.toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(teams).toBeFocused();

  if (hasTouch) await findTool.tap();
  else await findTool.press('ArrowDown');
  await expect(input).toBeFocused();
  await input.fill('payment delivery');
  const delivery = searchPanel.getByRole('link', {name: 'Delivery & payments', exact: true});
  await expect(delivery).toBeVisible();
  expect(await searchPanel.evaluate(panel => panel.scrollWidth)).toBeLessThanOrEqual(await searchPanel.evaluate(panel => panel.clientWidth));
  await searchPanel.getByRole('button', {name: 'Close tool search'}).click();
  await expect(findTool).toBeFocused();
  await expect(searchPanel).toBeHidden();

  await findTool.click();
  await input.fill('payment delivery');
  await delivery.click();
  await expect(page).toHaveURL(/\/preview\/delivery$/);
  await expect(current).toHaveText('Delivery & payments');
  await page.goBack();
  await expect(page).toHaveURL(/\/preview\/teams\?tab=leads$/);
  await expect(current).toHaveText('Client leads');
  await expect(page.getByRole('tab', {name: 'Leads', selected: true})).toBeVisible();
});
