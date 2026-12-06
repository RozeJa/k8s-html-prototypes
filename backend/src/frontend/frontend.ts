import type { Response } from 'express';

/** Hashed `vite build` assets never change under the same name. */
export function sendAsset(res: Response, distDir: string, assetPath: string): void {
  // send() decodes the path and refuses `..`, so nothing outside the directory is served.
  res.sendFile(assetPath, { root: `${distDir}/assets`, immutable: true, maxAge: '1y' }, (error) => {
    if (error && !res.headersSent) res.sendStatus(404);
  });
}

export function sendIndex(res: Response, distDir: string): void {
  // A cached index.html would keep pointing at assets of the previous build.
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile('index.html', { root: distDir });
}
