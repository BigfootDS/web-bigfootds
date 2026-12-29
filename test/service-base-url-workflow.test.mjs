import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parse } from 'yaml';

const workflowUrl = new URL('../.github/workflows/cd.yml', import.meta.url);

test('maps canonical service origins into the correct website build environments', async () => {
  const workflow = await readFile(workflowUrl, 'utf8');


  assert.match(workflow, /PUBLIC_MS_NEWS_BASE_URL: \$\{\{ vars\.MS_NEWS_BASE_URL \}\}/);
  assert.match(workflow, /PUBLIC_MS_AUTH_BASE_URL: \$\{\{ vars\.MS_AUTH_BASE_URL \}\}/);
  assert.match(workflow, /PUBLIC_MS_ACCOUNTS_BASE_URL: \$\{\{ vars\.MS_ACCOUNTS_BASE_URL \}\}/);
  assert.match(workflow, /PUBLIC_MS_USERRELATIONS_BASE_URL: \$\{\{ vars\.MS_USERRELATIONS_BASE_URL \}\}/);

  assert.match(workflow, /PUBLIC_MS_LIVEOPSCONFIG_BASE_URL: \$\{\{ vars\.MS_LIVEOPSCONFIG_BASE_URL \}\}/);
  assert.doesNotMatch(workflow, /MS_(ISSUETRACKER|PLAYERGAMEDATA|GAMEACTIONS)_BASE_URL/);
  assert.doesNotMatch(workflow, /MS_NEWS_PUBLIC_API_BASE_URL|PUBLIC_EVENTS_API_BASE_URL|ISSUE_TRACKER_SERVICE_TOKEN|MS_AUTH_SERVICE_TOKEN/);
});

test('only approved main builds can refresh Pages and no clock or event payload selects a revision', async () => {
  const workflow = parse(await readFile(workflowUrl, 'utf8'));
  assert.doesNotMatch(JSON.stringify(workflow), /news-publication-refresh|MS_NEWS_LOCALES/);
  assert.deepEqual(Object.keys(workflow.on).sort(), ['push', 'workflow_dispatch']);
  assert.ok(Object.hasOwn(workflow.on, 'workflow_dispatch'));
  assert.deepEqual(workflow.on.push.branches, ['main']);
  assert.deepEqual(workflow.jobs.build.concurrency, { group: 'public-site-pages-deploy', 'cancel-in-progress': true });
  assert.doesNotMatch(JSON.stringify(workflow.jobs), /client_payload|github\.event|GITHUB_EVENT_PATH|NEWS_REFRESH_GITHUB_TOKEN/i);

  const job = workflow.jobs.build;
  assert.equal(job.if, "github.ref == 'refs/heads/main' && vars.PAGES_DEPLOY_SHA == github.sha");
  const build = job.steps.findIndex(step => step.run?.includes('npm run build'));
  const upload = job.steps.findIndex(step => step.uses?.startsWith('actions/upload-pages-artifact@'));
  const deploy = job.steps.findIndex(step => step.uses?.startsWith('actions/deploy-pages@'));
  assert.ok(build >= 0 && upload > build && deploy > upload);
  for (const index of [build, upload, deploy]) assert.equal(job.steps[index].if, undefined);
  assert.equal(job.steps[build].env.MS_NEWS_BASE_URL, undefined);
  assert.equal(job.steps[build].env.MS_LIVEOPSCONFIG_BASE_URL, undefined);
  assert.deepEqual(Object.keys(job.steps[build].env).filter(key => key.startsWith('PUBLIC_')).sort(),
    ['ACCOUNTS', 'AUTH', 'LIVEOPSCONFIG', 'NEWS', 'USERRELATIONS'].map(service => 'PUBLIC_MS_' + service + '_BASE_URL'));
  assert.equal(job.steps[upload].with.path, './dist');
});
