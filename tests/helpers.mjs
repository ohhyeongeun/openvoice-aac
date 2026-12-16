import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const INDEX_PATH = fileURLToPath(new URL('../index.html', import.meta.url));
export const html = readFileSync(INDEX_PATH, 'utf8');

/** index.html 안의 순수 함수 블록만 꺼내 Node에서 실행합니다. */
export function loadCore() {
  const match = html.match(/<script id="openvoice-core">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('openvoice-core script not found');
  const sandbox = { Intl, Date, Array, Set, Math, Number, Object, String, Error, globalThis: {} };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(match[1], sandbox);
  return sandbox.OpenVoiceCore;
}
