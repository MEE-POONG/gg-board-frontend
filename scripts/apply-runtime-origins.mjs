import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function parseOrigin(value, name) {
  const trimmed = value?.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    console.error(`[startup] Invalid ${name}: ${trimmed}`);
    process.exit(1);
  }
}

export function applyRuntimeOrigins(baseDir) {
  const backendOrigin = parseOrigin(process.env.GG_BACKEND_URL, 'GG_BACKEND_URL');
  const explicitAdminOrigin = parseOrigin(process.env.GG_ADMIN_ORIGIN, 'GG_ADMIN_ORIGIN');
  const adminOrigin =
    explicitAdminOrigin ||
    (backendOrigin && backendOrigin.startsWith('https://') ? backendOrigin : null);

  if (!backendOrigin && !adminOrigin) return;

  const manifestPath = path.join(baseDir, '.next', 'routes-manifest.json');
  if (!existsSync(manifestPath)) {
    console.warn(`[startup] routes-manifest.json not found at ${manifestPath}`);
    return;
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  let changed = false;

  if (adminOrigin && Array.isArray(manifest.redirects)) {
    for (const rule of manifest.redirects) {
      if (rule?.source === '/admin/:path*' && typeof rule.destination === 'string') {
        const parsed = new URL(rule.destination);
        const nextDestination = `${adminOrigin}${parsed.pathname}${parsed.search}`;
        if (rule.destination !== nextDestination) {
          rule.destination = nextDestination;
          changed = true;
        }
      }
    }
  }

  if (backendOrigin && manifest.rewrites) {
    for (const bucket of ['beforeFiles', 'afterFiles', 'fallback']) {
      const rules = manifest.rewrites[bucket];
      if (!Array.isArray(rules)) continue;
      for (const rule of rules) {
        if (typeof rule?.destination === 'string' && /^https?:\/\//i.test(rule.destination)) {
          const parsed = new URL(rule.destination);
          const nextDestination = `${backendOrigin}${parsed.pathname}${parsed.search}`;
          if (rule.destination !== nextDestination) {
            rule.destination = nextDestination;
            changed = true;
          }
        }
      }
    }
  }

  if (changed) {
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  console.log(
    `[startup] Runtime origins: backend=${backendOrigin ?? '(build default)'}, admin=${adminOrigin ?? '(build default)'}`
  );
}

const runStandaloneServer = process.argv.includes('--server');
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const baseDir = runStandaloneServer ? scriptDir : process.cwd();

applyRuntimeOrigins(baseDir);

if (runStandaloneServer) {
  await import('./server.js');
}
