// Sanity checks on the rule catalogue and the manifest, so a typo can't ship.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { RULES, APPS } = require('../src/rules.js');

const SRC = path.join(__dirname, '..', 'src');
const appIds = new Set(APPS.map((a) => a.id));
const { document } = new JSDOM('').window;

test('every Google Search domain in the manifest is recognised as Search', () => {
  const Core = require('../src/core.js');
  const m = require('../src/manifest.json');
  const hosts = m.content_scripts.flatMap((c) => c.matches).filter((x) => x.includes('://www.google.'));
  assert.ok(hosts.length >= 150, `only ${hosts.length} search domains`);
  for (const h of hosts) assert.equal(Core.detectApp(h.replace('/*', '/search?q=x')), 'search', h);
});

test('rule ids are unique and apps are known', () => {
  const ids = new Set();
  for (const r of RULES) {
    assert.ok(!ids.has(r.id), `duplicate rule id ${r.id}`);
    ids.add(r.id);
    assert.ok(r.title && r.title.length < 100, `${r.id} needs a short title`);
    assert.ok(r.apps.length, `${r.id} has no apps`);
    for (const a of r.apps) assert.ok(appIds.has(a), `${r.id}: unknown app ${a}`);
  }
});

test('every selector is valid CSS', () => {
  for (const r of RULES) {
    for (const s of [...(r.selectors || []), ...Object.values(r.selectorsByApp || {}).flat(), ...(r.close || [])]) {
      assert.doesNotThrow(() => document.querySelector(s), `${r.id}: bad selector ${s}`);
    }
  }
});

test('every label pattern is anchored to the start', () => {
  for (const r of RULES) {
    for (const re of r.labels || []) assert.ok(re.source.startsWith('^'), `${r.id}: ${re} must start with ^`);
  }
});

test('label patterns do not match ordinary UI', () => {
  const ordinary = ['File', 'Share', 'Comment', 'Insert link', 'Gemini Gems', 'Define', 'All', 'Images', 'Send', 'Reply', 'Summary'];
  for (const r of RULES) {
    for (const re of r.labels || []) {
      for (const label of ordinary) assert.ok(!re.test(label), `${r.id}: ${re} wrongly matches "${label}"`);
    }
  }
});

test('manifest is valid and points at real files', () => {
  const m = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.permissions, ['storage'], 'no extra permissions');
  const files = [
    m.background.service_worker,
    m.action.default_popup,
    m.options_ui.page,
    ...Object.values(m.icons),
    ...m.content_scripts.flatMap((c) => c.js),
  ];
  for (const f of files) assert.ok(fs.existsSync(path.join(SRC, f)), `missing ${f}`);
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(m.version, pkg.version, 'manifest and package.json versions match');
  const msgs = JSON.parse(fs.readFileSync(path.join(SRC, '_locales/en/messages.json'), 'utf8'));
  assert.ok(msgs.extName.message.length <= 75, 'store name limit');
  assert.ok(msgs.extDescription.message.length <= 132, 'store description limit');
});
