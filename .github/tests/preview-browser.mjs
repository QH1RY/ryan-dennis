import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const browser = process.env.BROWSER;
const preview = new URL(process.env.PREVIEW_URL);
assert.match(preview.hostname, /^[a-f0-9]{8}-ryan-dennis\.quirkyhire-762\.workers\.dev$/);

async function driver(path, method = 'GET', body) {
  const response = await fetch('http://127.0.0.1:4444' + path, {
    method,
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(value.message || path + ': ' + response.status);
  return value;
}

async function eventually(check, message) {
  const deadline = Date.now() + 12000;
  do {
    if (await check()) return;
    await delay(150);
  } while (Date.now() < deadline);
  throw new Error(message);
}

await eventually(() => driver('/status').then(status => status.ready).catch(() => false), 'WebDriver did not become ready');

async function testSession(mode) {
  const preferences = {
    'ui.prefersReducedMotion': mode === 'reduced' ? 1 : 0,
    'webgl.disabled': mode === 'blocked',
  };
  const capabilities = { browserName: browser };
  if (browser === 'firefox') capabilities['moz:firefoxOptions'] = { prefs: preferences };
  const session = await driver('/session', 'POST', { capabilities: { alwaysMatch: capabilities } });
  const base = '/session/' + session.sessionId;
  const execute = (script, ...args) => driver(base + '/execute/sync', 'POST', { script, args });

  try {
    await driver(base + '/window/rect', 'POST', { width: 1250, height: 900 });
    await driver(base + '/url', 'POST', { url: preview.href });
    await eventually(() => execute('return !document.querySelector(".experiment").hidden'), 'Site interaction did not initialize');
    await eventually(() => execute('return document.fonts.status === "loaded"'), 'Display font did not settle');

    const state = await execute(`
      const root = document.documentElement;
      return {
        heading: document.querySelector('h1').textContent.trim(),
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        moving: root.classList.contains('motion-enabled'),
        width: root.clientWidth,
        scrollWidth: root.scrollWidth,
        brokenAnchors: [...document.querySelectorAll('a[href^="#"]')].filter(link => !document.getElementById(link.hash.slice(1))).length
      };
    `);
    assert.match(state.heading, /Think\.\s*Create\.\s*Engage\./i);
    assert.ok(state.scrollWidth <= state.width + 1, `Horizontal overflow: viewport ${state.width}px, document ${state.scrollWidth}px`);
    assert.equal(state.brokenAnchors, 0);
    await eventually(() => execute('return document.querySelector(".hero-sculpture").naturalWidth > 0'), 'Static hero artwork did not load');

    const hero = () => execute(`
      const stage = document.querySelector('.hero-stage');
      return {
        shown: stage.dataset.renderer === 'webgl',
        fallback: getComputedStyle(stage.querySelector('.hero-sculpture')).visibility === 'visible',
        toggle: !document.querySelector('.motion-toggle').hidden
      };
    `);
    if (mode === 'reduced') {
      assert.equal(state.reduced, true);
      assert.equal(state.moving, false);
      assert.deepEqual(await hero(), { shown: false, fallback: true, toggle: false });
    } else if (mode === 'blocked') {
      assert.equal(await execute('return document.createElement("canvas").getContext("webgl2") === null'), true);
      assert.deepEqual(await hero(), { shown: false, fallback: true, toggle: true });
    } else {
      const supported = await execute('return Boolean(document.createElement("canvas").getContext("webgl2"))');
      if (supported && state.moving) {
        await eventually(async () => (await hero()).shown, 'WebGL did not produce a visible frame');
        const lossSupported = await execute(`
          const extension = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
          if (!extension) return false;
          window.testWebglLoss = extension;
          extension.loseContext();
          return true;
        `);
        if (lossSupported) {
          await eventually(async () => (await hero()).fallback, 'Context loss did not show fallback');
          await execute('window.testWebglLoss.restoreContext()');
          await eventually(async () => (await hero()).shown, 'Context restoration did not restore WebGL');
        }
        console.log('WebGL active. Context loss and recovery:', lossSupported ? 'passed' : 'extension unavailable');
      } else {
        assert.equal((await hero()).fallback, true);
        console.log('Static fallback passed.', { webglAvailable: supported, reducedMotion: state.reduced });
      }
    }

    const interaction = await execute(`
      document.querySelector('[data-choice]').click();
      document.querySelector('.experiment-next').click();
      return {
        remembered: document.querySelector('.experiment-body').dataset.scene,
        focus: document.activeElement.id,
        title: document.querySelector('#experiment-title').textContent
      };
    `);
    assert.deepEqual(interaction, {
      remembered: 'remember', focus: 'experiment-title', title: 'A moment of surprise.',
    });
    console.log(browser, session.capabilities.browserVersion, mode, 'passed on', preview.href);
  } finally {
    await driver(base, 'DELETE');
  }
}

await testSession('normal');
if (browser === 'firefox') {
  await testSession('reduced');
  await testSession('blocked');
}
