import fs from 'node:fs';
import path from 'node:path';
import type { RequestHandler } from 'express';

// Only Vite's hashed build assets are immutable. HTML and user photos are not.
export function serveBuiltAssets(directory: string): RequestHandler {
  return (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || !/^\/[\w-]+-[\w-]{8,}\.(?:js|mjs|css)$/.test(req.path)) return next();
    const file = path.join(directory, path.basename(req.path));
    if (!fs.existsSync(file)) return next();
    res.vary('Accept-Encoding');
    const encoding = req.headers['accept-encoding'] ? req.acceptsEncodings('br', 'gzip', 'identity') : 'identity';
    const suffix = encoding === 'br' ? '.br' : encoding === 'gzip' ? '.gz' : '';
    const compressed = suffix && fs.existsSync(file + suffix);
    res.type(path.extname(file));
    if (compressed) res.setHeader('Content-Encoding', encoding as string);
    res.sendFile(compressed ? file + suffix : file, { maxAge: '1y', immutable: true }, error => {
      if (!error) return;
      if (!res.headersSent) res.removeHeader('Content-Encoding');
      next(error);
    });
  };
}
