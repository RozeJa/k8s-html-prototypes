import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface FrontendDist {
  /** Value for `FRONTEND_DIST_DIR`. */
  dir: string;
  indexHtml: string;
  asset: { path: string; body: string };
  /** A file next to `dir`, must never be served. */
  outsideFile: { name: string; body: string };
  remove(): void;
}

/** A fake built frontend in a temporary directory, shaped like `vite build` output. */
export function createFrontendDist(): FrontendDist {
  const root = mkdtempSync(join(tmpdir(), 'portal-fe-'));
  const dir = join(root, 'dist');
  const indexHtml =
    '<!doctype html><html><head><script type="module" src="/assets/index-a1b2c3.js"></script></head><body><div id="root">B02-SPA</div></body></html>';
  const asset = { path: '/assets/index-a1b2c3.js', body: 'console.log("B02-ASSET");' };
  const outsideFile = { name: 'secret.txt', body: 'B02-SECRET' };

  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), indexHtml);
  writeFileSync(join(dir, asset.path), asset.body);
  writeFileSync(join(root, outsideFile.name), outsideFile.body);

  return {
    dir,
    indexHtml,
    asset,
    outsideFile,
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}
