import { expect } from '/home/user/oss-new/control/runtime/index.mjs';

/** Pick an option from a Base UI select whose trigger has this test id. */
export async function pickOption(page, triggerTestId, optionText) {
  await page.getByTestId(triggerTestId).click();
  await page.getByRole('option', { name: optionText, exact: true }).click();
}

/** Create a project from the home page and open it. Returns its id. */
export async function createProject(page, name) {
  await page.goto('/');
  await page.getByTestId('new-project-name').fill(name);
  await page.getByTestId('create-project').click();
  const row = page.getByTestId('project-row').filter({ hasText: name });
  await expect(row).toBeVisible();
  await row.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname.split('/').pop();
}

/** Add a location to the open project and land in its studio. Returns its id. */
export async function createLocation(page, name, source) {
  await page.getByTestId('new-location-name').fill(name);
  await pickOption(page, 'location-source', source);
  await page.getByTestId('create-location').click();
  await expect(page.getByTestId('viewport').locator('canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  return new URL(page.url()).pathname.split('/')[2];
}

export async function saveScene(page) {
  await page.getByTestId('save-scene').click();
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
}
