#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const TARGET_DIRS = ['src', 'electron', 'scripts', 'public', 'test'];
const EXTENSIONS = new Set(['.js', '.mjs', '.cjs']);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'vendor') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXTENSIONS.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

const files = TARGET_DIRS.flatMap((d) => walk(path.join(ROOT, d))).sort();
let failed = 0;

for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed += 1;
    console.error(`[SYNTAX ERROR] ${path.relative(ROOT, file)}`);
    if (err.stderr) console.error(String(err.stderr).trim());
  }
}

if (failed > 0) {
  console.error(`Lint failed: ${failed} file(s) with syntax errors out of ${files.length}.`);
  process.exit(1);
}
console.log(`Lint passed: ${files.length} JS/MJS/CJS files checked across ${TARGET_DIRS.join(', ')}.`);
