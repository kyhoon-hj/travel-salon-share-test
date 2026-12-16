import fs from 'node:fs/promises';
import path from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

export function compressedAssets(): Plugin {
  let outputDirectory = '';
  return {
    name: 'one-world-compressed-assets', apply: 'build',
    configResolved(config) { outputDirectory = path.resolve(config.root, config.build.outDir, 'assets'); },
    async closeBundle() {
      // Sequential and inside the shared build gate; no separate background job.
      for (const name of await fs.readdir(outputDirectory)) {
        if (!/\.(?:js|mjs|css)$/.test(name)) continue;
        const file = path.join(outputDirectory, name);
        const bytes = await fs.readFile(file);
        if (bytes.length < 1024) continue;
        await fs.writeFile(file + '.br', brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }));
        await fs.writeFile(file + '.gz', gzipSync(bytes, { level: 6 }));
      }
    },
  };
}
