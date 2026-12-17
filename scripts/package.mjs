// Builds a portable Electron app folder for the requested platform.
//   node scripts/package.mjs win32        -> dist/Sayeban-win32-x64
//   node scripts/package.mjs linux        -> dist/Sayeban-linux-x64
//   node scripts/package.mjs darwin arm64 -> dist/Sayeban-darwin-arm64
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const platform = process.argv[2] || process.platform;
const arch = process.argv[3] || 'x64';
const platformKey = `${platform}-${arch}`;
const binDir = path.join(root, 'resources', 'bin', platformKey);
const exeName = platform === 'win32' ? 'sing-box.exe' : 'sing-box';

if (!fs.existsSync(path.join(binDir, exeName))) {
  console.error(`Engine binary not found: resources/bin/${platformKey}/${exeName}`);
  console.error('Run "npm run engine:fetch" first (or copy the sing-box files for this platform).');
  process.exit(1);
}

const outRoot = path.join(root, 'dist');
const iconFile = path.join(root, 'public', 'icons', 'icon.png');

const appPaths = await packager({
  dir: root,
  out: outRoot,
  name: 'Sayeban',
  executableName: platform === 'win32' ? 'Sayeban' : 'sayeban',
  platform,
  arch,
  overwrite: true,
  asar: false,
  prune: true,
  quiet: true,
  icon: fs.existsSync(iconFile) ? iconFile : undefined,
  appVersion: requireVersion(),
  win32metadata: {
    CompanyName: 'Sayeban',
    FileDescription: 'Sayeban proxy client',
    ProductName: 'Sayeban',
    OriginalFilename: 'Sayeban.exe',
  },
  ignore: [
    /^\/dist($|\/)/,
    /^\/data($|\/)/,
    /^\/test($|\/)/,
    /^\/scripts($|\/)/,
    /^\/preview-shots($|\/)/,
    /^\/release($|\/)/,
    /^\/node_modules($|\/)/,
    /^\/resources($|\/)/,
    /^\/README\.md$/,
    /^\/THIRD_PARTY_NOTICES\.md$/,
    /^\/\.gitignore$/,
  ],
});

function requireVersion() {
  return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
}

for (const appDir of appPaths) {
  const resDir = path.join(appDir, 'resources');
  const destBin = path.join(resDir, 'bin', platformKey);
  fs.mkdirSync(destBin, { recursive: true });
  fs.cpSync(binDir, destBin, { recursive: true });
  // wintun.dll must sit next to sing-box.exe; libcronet too.
  const seedSrc = path.join(root, 'resources', 'seed');
  const seedDest = path.join(resDir, 'seed');
  fs.mkdirSync(seedDest, { recursive: true });
  for (const name of fs.readdirSync(seedSrc)) {
    fs.copyFileSync(path.join(seedSrc, name), path.join(seedDest, name));
  }
  const rulesSrc = path.join(root, 'resources', 'rules');
  if (fs.existsSync(rulesSrc)) {
    const rulesDest = path.join(resDir, 'rules');
    fs.mkdirSync(rulesDest, { recursive: true });
    for (const name of fs.readdirSync(rulesSrc)) {
      fs.copyFileSync(path.join(rulesSrc, name), path.join(rulesDest, name));
    }
  }
  for (const notice of ['README.md', 'THIRD_PARTY_NOTICES.md']) {
    const src = path.join(root, notice);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(appDir, notice));
  }
  console.log(`Built: ${appDir}`);
  console.log(`  resources/bin/${platformKey} (${fs.readdirSync(destBin).join(', ')})`);
}
