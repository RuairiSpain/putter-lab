import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

// Page code cannot be imported in Node, but it can still be parsed.
const dir = new URL('..', import.meta.url).pathname;
for (const f of readdirSync(dir).filter(f => f.endsWith('.js')))
  test(`${f} parses`, () => { execFileSync(process.execPath, ['--check', dir + f], { stdio: 'pipe' }); });
