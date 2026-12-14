import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildsDir = path.join(rootDir, 'builds');
const prodBundle = path.join(buildsDir, 'aurelia-pos-production');

fs.mkdirSync(prodBundle, { recursive: true });
for (const dirName of ['server', 'web-dist', 'shared']) {
  fs.rmSync(path.join(prodBundle, dirName), { recursive: true, force: true });
}

// Copy compiled server, shared package, and built frontend dist into a self-contained portable release
fs.cpSync(path.join(rootDir, 'apps', 'server', 'dist'), path.join(prodBundle, 'server'), {
  recursive: true,
});
fs.cpSync(path.join(rootDir, 'apps', 'web', 'dist'), path.join(prodBundle, 'web-dist'), {
  recursive: true,
});
fs.cpSync(path.join(rootDir, 'packages', 'shared', 'dist'), path.join(prodBundle, 'shared'), {
  recursive: true,
});

fs.writeFileSync(
  path.join(prodBundle, 'package.json'),
  JSON.stringify({ name: 'aurelia-pos-production', version: '1.0.0', private: true, type: 'module' }, null, 2),
  'utf-8'
);

// Copy standalone launch script
fs.writeFileSync(
  path.join(prodBundle, 'start-aurelia.mjs'),
  `import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAureliaApp } from './server/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4000);
const { server } = createAureliaApp({
  dbPath: path.join(__dirname, 'data', 'aurelia.db'),
  uploadsDir: path.join(__dirname, 'uploads'),
  webDistDir: path.join(__dirname, 'web-dist'),
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(\`AureliaPOS Production Bundle running on http://localhost:\${PORT}\`);
});
`,
  'utf-8'
);

const manifest = {
  name: 'AureliaPOS Retail OS',
  version: '1.0.0',
  builtAt: new Date().toISOString(),
  artifacts: {
    webBundle: 'apps/web/dist',
    serverBundle: 'apps/server/dist',
    sharedPackage: 'packages/shared/dist',
    portableProductionBundle: 'builds/aurelia-pos-production',
    icons: [
      'apps/web/public/icons/pos-512.png',
      'apps/web/public/icons/customer-512.png',
      'apps/web/public/icons/driver-512.png',
    ],
    pwaManifests: [
      'apps/web/public/manifest-pos.webmanifest',
      'apps/web/public/manifest-customer.webmanifest',
      'apps/web/public/manifest-driver.webmanifest',
    ],
  },
};

fs.writeFileSync(
  path.join(buildsDir, 'BUILD_MANIFEST.json'),
  JSON.stringify(manifest, null, 2),
  'utf-8'
);

console.log('Packaged production build in', prodBundle);
