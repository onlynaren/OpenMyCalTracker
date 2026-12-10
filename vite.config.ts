import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';

function swPrecachePlugin(): Plugin {
  return {
    name: 'sw-precache-manifest',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve('dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const urls = ['/'];
      const hash = crypto.createHash('sha256');
      const walk = (dir: string) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else {
            const rel = '/' + path.relative(distDir, full).replace(/\\/g, '/');
            if (rel === '/sw.js' || rel === '/_headers') continue;
            urls.push(rel);
            hash.update(rel);
            hash.update(fs.readFileSync(full));
          }
        }
      };
      walk(distDir);

      const version = hash.digest('hex').slice(0, 10);
      const sw = fs
        .readFileSync(swPath, 'utf8')
        .replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = 'openmycaltracker-${version}';`)
        .replace(/const PRECACHE_URLS = \[[^\]]*\];/, `const PRECACHE_URLS = ${JSON.stringify(urls)};`);
      fs.writeFileSync(swPath, sw);
    }
  };
}

export default defineConfig({
  plugins: [preact(), tailwindcss(), swPrecachePlugin()],
  server: {
    headers: {
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    }
  },
  build: {
    target: 'es2022',
    sourcemap: false
  }
});
