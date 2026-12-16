// jsdom으로 index.html 전체를 띄워 실제 사용 흐름을 확인합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { html } from './helpers.mjs';

function boot(storage = {}) {
  const dom = new JSDOM(html, {
    url: 'https://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      for (const [k, v] of Object.entries(storage)) window.localStorage.setItem(k, v);
      window.confirm = () => true;
      window.__alerts = [];
      window.alert = (m) => window.__alerts.push(m);
    }
  });
  const { window } = dom;
  const q = (sel) => window.document.querySelector(sel);
  const qa = (sel) => Array.from(window.document.querySelectorAll(sel));
  const key = (node, k, extra = {}) =>
    node.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, ...extra }));
  return { dom, window, q, qa, key };
}

const tick = () => new Promise((r) => setTimeout(r, 5));

test('tapping a tile adds a chip; clear empties it', () => {
  const { q, qa } = boot();
  qa('#tileGrid .tile')[0].click();
  assert.equal(qa('#chipContainer .chip').length, 1);
  assert.match(q('#chipContainer').textContent, /네/);
  q('#btnClear').click();
  assert.equal(qa('#chipContainer .chip').length, 0);
});

test('category tabs support arrow keys', () => {
  const { q, key, window } = boot();
  const tab = q('#tab-core');
  assert.equal(tab.getAttribute('aria-selected'), 'true');
  key(tab, 'ArrowRight');
  assert.equal(q('#tab-medical').getAttribute('aria-selected'), 'true');
  assert.equal(window.document.activeElement.id, 'tab-medical');
  assert.equal(q('#tileGrid').getAttribute('aria-labelledby'), 'tab-medical');
  key(q('#tab-medical'), 'End');
  assert.equal(q('#tab-custom').getAttribute('aria-selected'), 'true');
});

test('add a tile with a combined emoji, persist it, delete it with the keyboard', async () => {
  const { window, q, qa, key } = boot();
  q('#btnAddTile').click();
  await tick();
  assert.ok(q('#modalAdd').classList.contains('open'));
  assert.equal(window.document.activeElement.id, 'inputEmoji');
  q('#inputEmoji').value = '👩‍⚕️';
  q('#inputKo').value = '간호사 불러주세요';
  q('#inputCat').value = 'custom';
  q('#formAddTile').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert.ok(!q('#modalAdd').classList.contains('open'));
  assert.equal(window.document.activeElement.id, 'btnAddTile');

  const saved = JSON.parse(window.localStorage.getItem('openvoice_aac_v1'));
  assert.equal(saved.customTiles[0].emoji, '👩‍⚕️');

  const custom = qa('#tileGrid .tile').find((n) => n.textContent.includes('간호사'));
  const del = custom.querySelector('.tile-del');
  // 삭제 버튼에서 Enter를 눌러도 카드가 문장에 들어가면 안 됩니다.
  key(del, 'Enter');
  assert.equal(qa('#chipContainer .chip').length, 0);
  del.click();
  assert.equal(JSON.parse(window.localStorage.getItem('openvoice_aac_v1')).customTiles.length, 0);
});

test('broken or hostile saved data does not run scripts or break the board', () => {
  const evil = JSON.stringify({
    lang: 'ko',
    rate: 99,
    history: ['<img src=x onerror=alert(1)>', 5],
    customTiles: [{ id: 'x', cat: 'core', emoji: '<svg onload=alert(2)>', ko: '<img src=x onerror=alert(3)>' }, 'junk']
  });
  const { window, q, qa } = boot({ openvoice_aac_v1: evil });
  assert.equal(qa('#tileGrid img').length, 0);
  assert.equal(qa('#historyList img').length, 0);
  const evilTile = qa('#tileGrid .tile').find((n) => n.textContent.includes('onerror'));
  evilTile.click();
  assert.equal(qa('#chipContainer img').length, 0);
  assert.deepEqual(window.__alerts, []);
  assert.equal(q('#rateValue').textContent, '1.4x');
});

test('escape closes the big screen and returns focus', async () => {
  const { window, q, key } = boot();
  q('#customInput').value = '도와주세요';
  q('#btnBigScreen').focus();
  q('#btnBigScreen').click();
  await tick();
  assert.ok(q('#bigScreen').classList.contains('open'));
  assert.equal(q('#bigScreenText').textContent, '도와주세요');
  key(window.document, 'Escape');
  assert.ok(!q('#bigScreen').classList.contains('open'));
  assert.equal(window.document.activeElement.id, 'btnBigScreen');
});

test('language switch updates labels and keeps the setting', () => {
  const { window, q } = boot();
  q('#btnLang').click();
  assert.equal(q('#lblSpeak').textContent, 'Speak');
  assert.equal(window.document.documentElement.lang, 'en');
  assert.equal(JSON.parse(window.localStorage.getItem('openvoice_aac_v1')).lang, 'en');
});

test('page declares a CSP that blocks network access', () => {
  const { q } = boot();
  const csp = q('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'none'/);
});
