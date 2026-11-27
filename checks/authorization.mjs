import { startRuntime, expect } from '/home/user/oss-new/control/runtime/index.mjs';
import { createProject, createLocation } from './lib.mjs';

const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(['/', '/library', '/health']);

  // No sign-in page of the app's own.
  for (const path of ['/login', '/signin', '/signup', '/logout', '/register']) {
    const res = await runtime.fetch(path, { role: 'owner' });
    expect(res.status).toBe(404);
    const anon = await runtime.fetch(path);
    expect(anon.status).not.toBe(200);
  }

  // The owner builds a project, a location, a cut, a library entry and a proposal.
  const owner = await (await runtime.context('owner')).newPage();
  const serverCalls = [];
  owner.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/_serverFn/')) {
      serverCalls.push({ url: new URL(req.url()).pathname + new URL(req.url()).search, body: req.postData(), headers: req.headers() });
    }
  });
  const projectId = await createProject(owner, 'Private heist');
  const locationId = await createLocation(owner, 'Vault', 'Empty floor');
  await owner.getByRole('tab', { name: 'Stage' }).click();
  await owner.getByTestId('add-asset-figure').click();
  await owner.getByTestId('save-pose').click();
  await owner.getByTestId('library-name').fill('Owner secret pose');
  await owner.getByTestId('library-save').click();
  await expect(owner.getByTestId('library-item').filter({ hasText: 'Owner secret pose' })).toBeVisible();
  await owner.getByTestId('save-shot').click();
  await expect(owner.getByText('Cut 1 saved')).toBeVisible();
  await owner.getByTestId('save-scene').click();
  await expect(owner.getByTestId('save-state')).toHaveText('Saved');
  const db = await runtime.database();
  await db.prepare("insert into proposals (id, user_id, project_id, location_id, base_version, name, summary, changes, status, created_at) values ('owner-prop', 'owner', ?, null, 0, 'Owner idea', 'x', ?, 'pending', '2026-11-27 10:00:00')")
    .bind(projectId, JSON.stringify({ add: [{ name: 'Slab', kind: 'floor', position: [0, 0, 0], rotation: [0, 0, 0], size: [4, 0.2, 4], color: 'muted' }], change: [], remove: [] })).run();

  // Capture the owner's own rename call to replay it as the member.
  await owner.goto('/');
  await owner.getByTestId('project-row').filter({ hasText: 'Private heist' }).getByTestId('rename-project').click();
  await owner.getByTestId('rename-input').fill('Private heist 2');
  await owner.getByTestId('rename-save').click();
  await expect(owner.getByTestId('project-row').filter({ hasText: 'Private heist 2' })).toBeVisible();
  const rename = serverCalls.at(-1);
  expect(rename).toBeTruthy();

  // The member sees none of it.
  const member = await (await runtime.context('member')).newPage();
  await member.goto('/');
  await expect(member.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  await expect(member.getByText('Private heist')).toHaveCount(0);
  for (const path of [`/projects/${projectId}`, `/locations/${locationId}`, `/locations/${locationId}/cuts`, '/proposals/owner-prop']) {
    await member.goto(path);
    await expect(member.getByTestId('not-found')).toBeVisible();
    await expect(member.getByText('Private heist')).toHaveCount(0);
    await expect(member.getByText('Owner idea')).toHaveCount(0);
  }
  await member.goto('/library');
  await expect(member.getByText('Owner secret pose')).toHaveCount(0);

  // Replaying the owner's server call as the member changes nothing.
  const replay = await runtime.fetch(rename.url, {
    role: 'member', method: 'POST',
    headers: { 'content-type': rename.headers['content-type'] ?? 'application/json', accept: rename.headers['accept'] ?? '*/*' },
    body: rename.body.replace('Private heist 2', 'Hijacked'),
  });
  expect(replay.status).not.toBe(500);
  const row = await db.prepare('select name from projects where id = ?').bind(projectId).first();
  expect(row.name).toBe('Private heist 2');
  const outsider = await runtime.fetch(rename.url, { role: 'outsider', method: 'POST', headers: { 'content-type': 'application/json' }, body: rename.body });
  expect([401, 403]).toContain(outsider.status);

  // Saving a proposal that belongs to someone else does nothing.
  await member.goto('/proposals/owner-prop');
  await expect(member.getByTestId('proposal-save')).toHaveCount(0);
  const prop = await db.prepare("select status from proposals where id = 'owner-prop'").first();
  expect(prop.status).toBe('pending');

  // The owner still has everything.
  await owner.goto(`/locations/${locationId}/cuts`);
  await expect(owner.getByTestId('cut-card')).toHaveCount(1);
  console.log('authorization: ok');
} finally {
  await runtime.close();
}
