import { build, dev } from './build.mjs';
import { checkRelease } from './check.mjs';
import { packageRelease } from './package.mjs';
import { syncVersion } from './version.mjs';
import { deploy } from './deploy.mjs';
import { obsidian } from './obsidian.mjs';
import { test } from './test.mjs';

/** Every command of tools/cli.mjs: { name, description, run(args) → exit code }. */
export const COMMANDS = [
  dev,
  build,
  test,
  deploy,
  obsidian,
  packageRelease,
  syncVersion,
  checkRelease,
];
