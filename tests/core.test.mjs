import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './helpers.mjs';

const Core = loadCore();

test('firstGrapheme keeps combined emoji whole', () => {
  assert.equal(Core.firstGrapheme('👩‍⚕️ 의료진'), '👩‍⚕️');
  assert.equal(Core.firstGrapheme('😮‍💨'), '😮‍💨');
  assert.equal(Core.firstGrapheme('   '), '');
  assert.equal(Core.firstGrapheme(42), '');
});

test('sanitizeTile trims, caps length and fixes category', () => {
  const tile = Core.sanitizeTile({ emoji: '🍎🍌', ko: '  사과\n주세요  ', en: '', cat: 'nope' }, 'u');
  assert.equal(tile.emoji, '🍎');
  assert.equal(tile.ko, '사과 주세요');
  assert.equal(tile.en, '사과 주세요');
  assert.equal(tile.cat, 'custom');
  assert.match(tile.id, /^u_/);

  const long = Core.sanitizeTile({ ko: '가'.repeat(500) }, 'u');
  assert.equal(Array.from(long.ko).length, Core.MAX_LABEL);

  assert.equal(Core.sanitizeTile({ ko: '', en: '  ' }, 'u'), null);
  assert.equal(Core.sanitizeTile('text', 'u'), null);
  assert.equal(Core.sanitizeTile({ en: 'Only English' }, 'u').ko, 'Only English');
});

test('mergeImportedTiles skips duplicates, junk and caps the total', () => {
  const existing = [Core.sanitizeTile({ ko: '물', en: 'Water', cat: 'daily' }, 'u')];
  const result = Core.mergeImportedTiles(existing, {
    customTiles: [
      { ko: '물', en: 'Water', cat: 'daily' },
      { ko: '산책', cat: 'daily' },
      { ko: '산책', cat: 'daily' },
      null,
      { emoji: '<img src=x onerror=alert(1)>', ko: '<b>굵게</b>' }
    ]
  });
  assert.equal(result.added, 2);
  assert.equal(result.skipped, 3);
  assert.equal(result.tiles.length, 3);
  // 글자는 그대로 두고(화면에는 textContent로만 넣음) 아이콘은 한 글자만 남깁니다.
  assert.equal(result.tiles[2].emoji, '<');

  assert.throws(() => Core.mergeImportedTiles([], { foo: 1 }));

  const many = Array.from({ length: Core.MAX_CUSTOM_TILES + 20 }, (_, i) => ({ ko: `카드 ${i}` }));
  const capped = Core.mergeImportedTiles([], many);
  assert.equal(capped.tiles.length, Core.MAX_CUSTOM_TILES);
  assert.equal(capped.skipped, 20);
});

test('sanitizeStoredTiles keeps ids and drops broken entries', () => {
  const tiles = Core.sanitizeStoredTiles([
    { id: 'u_1', ko: '하나' },
    { id: 'u_1', ko: '중복 id' },
    { id: 'bad id!', ko: '새 id' },
    7
  ]);
  assert.equal(tiles.length, 2);
  assert.equal(tiles[0].id, 'u_1');
  assert.notEqual(tiles[1].id, 'bad id!');
  assert.equal(Core.sanitizeStoredTiles('nope').length, 0);
});

test('sanitizeHistory and clampRate', () => {
  // vm 안에서 만든 배열이라 펼쳐서 비교합니다.
  assert.deepEqual([...Core.sanitizeHistory(['a', 'a', 3, '', 'b'])], ['a', 'b']);
  assert.equal(Core.sanitizeHistory(Array.from({ length: 20 }, (_, i) => `문장 ${i}`)).length, Core.MAX_HISTORY);
  assert.equal(Core.clampRate('9'), 1.4);
  assert.equal(Core.clampRate('abc'), 1.0);
  assert.equal(Core.clampRate(0.73), 0.7);
});
