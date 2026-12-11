const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sourceFile = process.env.WIE_PUBLIC_JS || path.join(__dirname, '../wie/assets/live.js');
const boot = "  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();";
const source = fs.readFileSync(sourceFile, 'utf8').replace(/\r\n/g, '\n');
assert.ok(source.includes(boot));
const instrumented = source.replace(boot,
  '  render = renderTimes; globalThis.fixture = {refresh, snapshot: () => ({current, connection})};');
const now = Date.parse('2026-12-11T11:50:00Z');
const existing = '2026-12-11T11:32:00Z';
const fallback = '2026-12-11T11:38:00Z';
const latest = '2026-12-11T11:49:00Z';

function snapshot(at, extra = {}) {
  return {schema:'wie.public-live/1', integrity:{status:'VERIFIED'}, generated_at:at, observed_at:at,
    diary:[], predictions:[], topics:[], universe:{nodes:[]}, freshness:{stale_after_seconds:7200}, ...extra};
}

function simulatedPage(initial, responses) {
  const labels = {freshness:{dataset:{}}, 'refresh-live':{}, observed:{}, generated:{}};
  const requestedHosts = [];
  const clock = class extends Date { static now() { return now; } };
  const context = {
    window:{WIE_INITIAL:initial, dispatchEvent() {}},
    document:{getElementById: id => labels[id]},
    CustomEvent: class { constructor(_, event) { this.detail = event.detail; } },
    Date:clock, AbortSignal,
    fetch: async (url, options) => {
      assert.equal(options.credentials, 'omit');
      requestedHosts.push(new URL(url, 'https://migaryos.com').hostname);
      assert.ok(responses.length, 'Unexpected request');
      const response = responses.shift();
      if (response instanceof Error) throw response;
      return {ok:true, json:async () => response};
    },
  };
  vm.runInNewContext(instrumented, context);
  return {refresh: context.fixture.refresh, displayed: context.fixture.snapshot, labels, requestedHosts};
}

test('malformed freshness metadata cannot replace a valid same-origin fallback', async () => {
  const page = simulatedPage(snapshot(existing),
    [snapshot('2026-12-11T11:48:00Z', {freshness:undefined}), snapshot(fallback)]);
  await page.refresh();
  assert.equal(page.displayed().current.generated_at, fallback);
  assert.equal(page.displayed().connection, 'fallback');
  assert.equal(page.labels.freshness.dataset.state, 'CONNECTION_ERROR');
  assert.equal(page.labels['refresh-live'].disabled, false);
  assert.deepEqual(page.requestedHosts, ['raw.githubusercontent.com', 'migaryos.com']);
});

test('a future publication cannot prevent the next normal refresh', async () => {
  const tomorrow = new Date(now + 86_400_000).toISOString();
  const page = simulatedPage(snapshot(existing), [snapshot(tomorrow), snapshot(fallback), snapshot(latest)]);
  await page.refresh();
  assert.equal(page.displayed().current.generated_at, fallback);
  await page.refresh();
  assert.equal(page.displayed().current.generated_at, latest);
  assert.equal(page.labels.freshness.dataset.state, 'FRESH');
});

test('valid primary publication with future observation uses a fallback', async () => {
  const page = simulatedPage(snapshot(existing), [
    snapshot(latest, {observed_at:'2026-12-12T11:49:00Z'}), snapshot(fallback),
  ]);
  await page.refresh();
  assert.equal(page.displayed().current.generated_at, fallback);
});

test('a future embedded snapshot cannot displace a correct primary response', async () => {
  const tomorrow = new Date(now + 86_400_000).toISOString();
  const page = simulatedPage(snapshot(tomorrow), [snapshot(latest)]);
  await page.refresh();
  assert.equal(page.displayed().current.generated_at, latest);
});

test('a valid blocked publication stays visible as unverified without freshness metadata', async () => {
  const page = simulatedPage(snapshot(existing), [snapshot(latest,
    {integrity:{status:'BLOCK'}, observed_at:null, freshness:undefined})]);
  await page.refresh();
  assert.equal(page.displayed().current.integrity.status, 'BLOCK');
  assert.equal(page.labels.freshness.dataset.state, 'UNAVAILABLE');
});

test('a primary outage does not roll the visible snapshot back to an older fallback', async () => {
  const page = simulatedPage(snapshot(latest),
    [new Error('transport'), snapshot('2026-12-05T21:57:19.551098Z')]);
  await page.refresh();
  assert.equal(page.displayed().current.generated_at, latest);
  assert.equal(page.labels.freshness.dataset.state, 'CONNECTION_ERROR');
});
