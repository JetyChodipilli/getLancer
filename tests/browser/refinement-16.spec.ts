import {expect,test,type Page} from '@playwright/test';

const previewControls=(page:Page)=>page.locator('.studio-preview');
const opportunities=(page:Page)=>page.getByRole('region',{name:'Team opportunities'});

async function openTeams(page:Page,path='/preview/teams'){
 await page.goto(path,{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('tablist',{name:'Team workspace sections'})).toBeVisible({timeout:20000});
}

test('team context and contribution stay visible when switching sections and returning from a profile',async({page})=>{
 await openTeams(page,'/preview/teams?team=team-studio&tab=projects');
 const roleAndVisibility=page.getByRole('group',{name:'Your team role and profile visibility'});
 await expect(roleAndVisibility.getByText('Owner',{exact:true})).toBeVisible();
 await expect(roleAndVisibility.getByText('Public team profile',{exact:true})).toBeVisible();
 await expect(page.getByRole('tab',{name:'Projects',selected:true})).toBeVisible();
 await expect(page.getByText('Shared publicly',{exact:true})).toBeVisible();

 await page.getByText('Create a team',{exact:true}).click();
 await page.getByLabel('Team name',{exact:true}).fill('Fieldwork Studio');
 await page.getByLabel('What does your team build?',{exact:true}).fill('Tools for field researchers and project reviewers.');
 await page.getByLabel('Typical project budget range',{exact:true}).fill('5k to 25k');
 await page.getByRole('button',{name:'Create team',exact:true}).click();
 const team=page.getByLabel('Your team',{exact:true});
 await expect(team.locator('option:checked')).toHaveText('Fieldwork Studio');
 await expect(page.getByRole('tab',{name:'Projects',selected:true})).toBeVisible();

 await page.getByRole('tab',{name:'Members',exact:true}).click();
 await expect(team.locator('option:checked')).toHaveText('Fieldwork Studio');
 await expect(page).toHaveURL(/[?&]tab=members(?:&|$)/);
 await team.selectOption('team-studio');
 await expect(page.getByRole('heading',{name:'Northstar Studio',exact:true})).toBeVisible();
 await expect(page.getByRole('tab',{name:'Members',selected:true})).toBeVisible();
 await previewControls(page).locator('summary').click();
 await page.getByRole('button',{name:'View public profile',exact:true}).click();
 await expect(page.getByText('Shared with consent',{exact:true})).toBeVisible();
 await previewControls(page).getByRole('button',{name:'Open team workspace',exact:true}).click();
 await expect(team).toHaveValue('team-studio');
 await expect(page.getByRole('tab',{name:'Members',selected:true})).toBeVisible();
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(team).toHaveValue('team-studio');
 await expect(page.getByRole('tab',{name:'Members',selected:true})).toBeVisible();
});

test('overview routes authorized leads, applicants and pending invitations to their sections',async({page})=>{
 await openTeams(page);
 await opportunities(page).getByRole('button',{name:/Customer portal for a design practice.*New client request/}).click();
 await expect(page.getByRole('tab',{name:'Leads',selected:true})).toBeFocused();
 await expect(page.getByRole('heading',{name:'Shared client leads',exact:true})).toBeVisible();

 const preview=previewControls(page);
 await preview.locator('summary').click();
 const actor=preview.getByLabel('Preview actor');
 await actor.selectOption('member');
 await expect(page.getByRole('group',{name:'Your team role and profile visibility'}).getByText('Member',{exact:true})).toBeVisible();
 await expect(page.getByRole('tab',{name:'Leads',exact:true})).toHaveCount(0);
 await expect(opportunities(page).getByText('Customer portal for a design practice',{exact:true})).toHaveCount(0);

 await actor.selectOption('applicant');
 await expect(page.getByRole('heading',{name:'A place for your next collaboration.',exact:true})).toBeVisible();
 await preview.getByRole('button',{name:'Explore sample teams',exact:true}).click();
 await page.getByRole('button',{name:/Meet the team/}).click();
 await page.getByText('Apply for this role',{exact:true}).click();
 await page.getByLabel('Introduce yourself and your relevant work',{exact:true}).fill('I have built accessible project review tools.');
 await page.getByRole('button',{name:'Send application',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'Sample application recorded locally.'})).toBeVisible();

 await actor.selectOption('owner');
 await opportunities(page).getByRole('button',{name:/Amara Okafor.*Applicant to review/}).click();
 await expect(page.getByRole('tab',{name:'Recruitment',selected:true})).toBeFocused();
 await page.getByRole('button',{name:'Shortlist',exact:true}).click();
 await page.getByRole('button',{name:'Invite to join',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'Invitation sent.'})).toBeVisible();

 await page.getByRole('tab',{name:'Overview',exact:true}).click();
 await opportunities(page).getByRole('button',{name:/Amara Okafor.*Invitation awaiting a response/}).click();
 await expect(page.getByRole('tab',{name:'Members',selected:true})).toBeFocused();
 await expect(page.getByRole('heading',{name:'Sent invitations',exact:true})).toBeVisible();
 await actor.selectOption('applicant');
 const invitations=page.getByRole('region',{name:'Your invitations',exact:true});
 await expect(invitations.getByRole('button',{name:'Accept invitation',exact:true})).toBeVisible();
});
