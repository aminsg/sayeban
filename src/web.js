'use strict';

/**
 * Standalone web mode: serves the same UI and API as the Electron shell.
 * Useful for development, preview environments and remote machines.
 *   npm run web   (http://127.0.0.1:3000, or 0.0.0.0:$PORT)
 */

const path = require('path');
const { createApp } = require('./server');
const { resourcesDir, publicDir, dataDir, projectRoot } = require('./paths');

async function main() {
  const app = createApp({
    dataDir: dataDir(),
    resourcesDir: resourcesDir(),
    publicDir: publicDir(),
    host: process.env.HOST || '0.0.0.0',
    port: Number(process.env.PORT) || 3000,
    version: require(path.join(projectRoot(), 'package.json')).version,
  });
  const info = await app.listen();
  console.log(`Sayeban web is running at ${info.url}`);
  console.log(`Data directory: ${dataDir()}`);

  const shutdown = async () => {
    try {
      await app.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start Sayeban:', err);
  process.exit(1);
});
