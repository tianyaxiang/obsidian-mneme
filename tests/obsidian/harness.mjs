// Runs checks inside a real Obsidian: a separate copy with its own temporary profile opens a test vault with the built
// plugin, and the DevTools protocol drives it, as tests/helpers/browser.mjs drives Chrome. The Obsidian in use is
// not touched: the copy has its own settings folder and its own vault.
import { spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { projectDir } from '../helpers/load.mjs';

const PLUGIN_ID = 'neurapress-mneme';

/** The Obsidian program: OBSIDIAN_APP, or where the installer puts it on each system. */
export const obsidianApp = [
  process.env.OBSIDIAN_APP,
  '/Applications/Obsidian.app/Contents/MacOS/Obsidian',
  ...['LOCALAPPDATA', 'PROGRAMFILES'].flatMap((variable) =>
    process.env[variable]
      ? [
          join(process.env[variable], 'Programs', 'Obsidian', 'Obsidian.exe'),
          join(process.env[variable], 'Obsidian', 'Obsidian.exe'),
        ]
      : [],
  ),
  '/usr/bin/obsidian',
  '/opt/Obsidian/obsidian',
].find((candidate) => candidate && existsSync(candidate));

/** Obsidian's own settings folder, where it keeps the app updates it downloaded. */
function obsidianConfig() {
  if (process.platform === 'darwin')
    return join(homedir(), 'Library', 'Application Support', 'obsidian');
  if (process.platform === 'win32') return join(process.env.APPDATA ?? '', 'obsidian');
  return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'obsidian');
}

/** The newest app update the user's Obsidian downloaded, so the copy runs the same version. */
function latestAppPackage() {
  const folder = obsidianConfig();
  if (!existsSync(folder)) return null;
  const version = (name) => name.match(/\d+/g).map(Number);
  const newer = (a, b) => {
    const [x, y] = [version(a), version(b)];
    for (let index = 0; index < Math.max(x.length, y.length); index++)
      if ((x[index] ?? 0) !== (y[index] ?? 0)) return (x[index] ?? 0) - (y[index] ?? 0);
    return 0;
  };
  const [latest] = readdirSync(folder)
    .filter((name) => /^obsidian-[\d.]+\.asar$/.test(name))
    .sort((a, b) => newer(b, a));
  return latest ? join(folder, latest) : null;
}

/** A test vault with the built plugin turned on, and an Obsidian profile that opens it. */
function prepare(files, pluginData) {
  const root = mkdtempSync(join(tmpdir(), 'mneme-obsidian-'));
  // The window's title shows the vault's name, which tells the copy from the Obsidian in use.
  const vault = join(root, 'Mneme-test');
  const profile = join(root, 'profile');
  const plugin = join(vault, '.obsidian', 'plugins', PLUGIN_ID);
  mkdirSync(plugin, { recursive: true });
  mkdirSync(profile, { recursive: true });
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(vault, path)), { recursive: true });
    writeFileSync(join(vault, path), content, 'utf8');
  }
  for (const file of ['main.js', 'manifest.json', 'styles.css'])
    copyFileSync(join(projectDir, file), join(plugin, file));
  writeFileSync(join(plugin, 'data.json'), JSON.stringify(pluginData), 'utf8');
  writeFileSync(
    join(vault, '.obsidian', 'community-plugins.json'),
    JSON.stringify([PLUGIN_ID]),
    'utf8',
  );
  const app = latestAppPackage();
  if (app) copyFileSync(app, join(profile, app.slice(dirname(app).length + 1)));
  writeFileSync(
    join(profile, 'obsidian.json'),
    JSON.stringify({ vaults: { '5ec0d0b1a1e2f3a4': { path: vault, ts: Date.now(), open: true } } }),
    'utf8',
  );
  return { root, vault, profile };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Wait until `check` gives something, at most `timeout` ms. */
async function until(check, timeout, what) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await sleep(250);
  }
}

/** The DevTools protocol over the window's WebSocket. */
async function connect(port) {
  const page = await until(
    async () => {
      try {
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        return targets.find((target) => target.type === 'page' && /index\.html/.test(target.url));
      } catch {
        return null;
      }
    },
    60000,
    "Obsidian's window",
  );
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let lastId = 0;
  const waiting = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const command = waiting.get(message.id);
    if (!command) return;
    waiting.delete(message.id);
    if (message.error) command.reject(new Error(`${command.method}: ${message.error.message}`));
    else command.resolve(message.result);
  });
  // Commands left without an answer when the window goes, e.g. when Obsidian quits or crashes, fail instead of waiting.
  socket.addEventListener('close', () => {
    for (const command of waiting.values())
      command.reject(new Error(`${command.method}: the window closed`));
    waiting.clear();
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN)
        return reject(new Error(`${method}: the window closed`));
      const id = ++lastId;
      waiting.set(id, { method, resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  /** Run a function of the page, given as source, and return its result. */
  const evaluate = async (source) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${source})()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return { send, evaluate, close: () => socket.close() };
}

/** Start the copy of Obsidian with the profile, and connect once its vault has loaded and the plugin runs. */
async function launch(profile, helpers) {
  rmSync(join(profile, 'DevToolsActivePort'), { force: true });
  const started = Date.now();
  const child = spawn(obsidianApp, [`--user-data-dir=${profile}`, '--remote-debugging-port=0'], {
    stdio: 'ignore',
  });
  try {
    // Chromium writes the port it chose into the profile.
    const port = await until(
      () => {
        const file = join(profile, 'DevToolsActivePort');
        return existsSync(file) ? Number(readFileSync(file, 'utf8').split('\n')[0]) : null;
      },
      60000,
      'the debugging port',
    );
    const devtools = await connect(port);
    // The window keeps the focus as far as the page can tell, without taking it from the apps in use: menus close
    // when their window loses the focus.
    await devtools.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await devtools.evaluate(helpers);
    await devtools.evaluate(`async () => {
      await sbt.until(() => window.app?.workspace?.layoutReady, 60000, 'the vault');
      // A vault with plugins opened for the first time asks whether to trust its author.
      await sbt.trustPlugins('${PLUGIN_ID}');
      return true;
    }`);
    return { child, devtools, startup: Date.now() - started };
  } catch (error) {
    child.kill();
    throw error;
  }
}

/**
 * Quit the copy as its Quit menu does, so it saves and closes cleanly: killed by a signal, it crashes on the way out,
 * and macOS reports the crash as Obsidian quitting unexpectedly. The signal is kept for a copy that does not quit.
 */
async function quit({ child, devtools }) {
  const exited =
    child.exitCode === null && child.signalCode === null
      ? new Promise((resolve) => child.once('exit', () => resolve(true)))
      : Promise.resolve(true);
  try {
    await devtools.evaluate(`() => {
      setTimeout(() => require('electron').remote.app.quit());
      return true;
    }`);
  } catch {
    // The window is gone already; the signal below ends the copy.
  }
  devtools.close();
  if (await Promise.race([exited, sleep(10000)])) return;
  child.kill();
  await Promise.race([exited, sleep(5000)]);
}

/** Run steps in Obsidian's window, with `capture` after each one when screenshots are kept. */
async function runSteps(devtools, steps, results, capture, prefix = '') {
  for (const step of steps) {
    const name = prefix + step.name;
    try {
      results.push({ name, ok: true, value: await devtools.evaluate(step.run) });
    } catch (error) {
      results.push({ name, ok: false, value: String(error.message ?? error) });
    }
    await capture?.(devtools, name);
  }
}

/** Save a screenshot of Obsidian's window after each step, numbered in order, in a folder holding only this run's. */
function screenshotsIn(folder) {
  if (!folder) return null;
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  let taken = 0;
  return async (devtools, name) => {
    const { data } = await devtools.send('Page.captureScreenshot', { format: 'png' });
    const file = `${String(++taken).padStart(2, '0')}-${name.replace(/[^\p{L}\p{N}_-]+/gu, '-')}.png`;
    writeFileSync(join(folder, file), Buffer.from(data, 'base64'));
  };
}

/**
 * Open a test vault in a separate Obsidian and run the steps of a scenario in it: each step is a function run in
 * Obsidian's window, given as source, with the helpers of `helpers` as `window.sbt`. With `afterRestart`, Obsidian
 * then quits and starts again with the same profile and vault, e.g. to see what the plugin kept, and runs those
 * steps too. Returns each step's result.
 */
export async function runInObsidian({
  files,
  pluginData,
  helpers,
  steps,
  afterRestart,
  screenshots,
}) {
  if (!obsidianApp) throw new Error('Obsidian not found; set OBSIDIAN_APP to its program');
  const { root, profile } = prepare(files, pluginData);
  const capture = screenshotsIn(screenshots);
  const results = [];
  let running = null;
  try {
    running = await launch(profile, helpers);
    results.push({ name: 'startup', ok: true, value: `${running.startup} ms` });
    await runSteps(running.devtools, steps, results, capture);
    if (afterRestart) {
      await quit(running);
      running = await launch(profile, helpers);
      results.push({ name: 'restart:startup', ok: true, value: `${running.startup} ms` });
      await runSteps(running.devtools, afterRestart, results, capture, 'restart:');
    }
    return results;
  } finally {
    if (running) await quit(running);
    await sleep(500);
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      // Windows may hold the profile a moment longer; a temporary folder left behind does no harm.
    }
  }
}
