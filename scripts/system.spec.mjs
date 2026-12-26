import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createSystem } from './system.mjs';

describe('createSystem', () => {
  let root;
  let system;
  const messages = [];

  before(() => {
    root = mkdtempSync(join(tmpdir(), 'dev-script-'));
    system = createSystem({ root, log: (message) => messages.push(message) });
  });

  after(() => rmSync(root, { recursive: true, force: true }));

  it('looks for files inside the repository', () => {
    writeFileSync(join(root, '.env'), '');

    assert.equal(system.exists('.env'), true);
    assert.equal(system.exists('frontend/node_modules'), false);
  });

  it('returns the exit code of a command', async () => {
    assert.equal(await system.run('node -e "process.exit(0)"', '.', { quiet: true }), 0);
    assert.equal(await system.run('node -e "process.exit(7)"', '.', { quiet: true }), 7);
  });

  it('stops a running command and its children', async () => {
    const running = system.start('node -e "setInterval(() => {}, 1000)"', '.', { stdio: 'ignore' });

    await running.stop();
    await running.stop();

    assert.notEqual(await running.exited, 0);
  });

  it('knows whether a port and a URL answer', async () => {
    const server = createServer((request, response) => response.end('ok'));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const url = `http://127.0.0.1:${port}`;

    assert.equal(await system.isPortFree(port), false);
    assert.equal(await system.isUp(url), true);

    await new Promise((resolve) => server.close(resolve));

    assert.equal(await system.isPortFree(port), true);
    assert.equal(await system.isUp(url), false);
  });

  it('has nothing to stop without an embedded database', async () => {
    await system.stopEmbeddedDatabase({ graceMs: 100 });
    await system.stopEmbeddedDatabase({ graceMs: 0 });
  });

  it('stops an embedded database left running', async () => {
    const database = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
    const exited = new Promise((resolve) => database.once('exit', resolve));
    mkdirSync(join(root, 'backend/.local-db'), { recursive: true });
    writeFileSync(join(root, 'backend/.local-db/postmaster.pid'), `${database.pid}\n`);

    await system.stopEmbeddedDatabase({ graceMs: 100 });
    await exited;

    assert.ok(messages.includes('Stopping the embedded PostgreSQL...'));
  });

  it('stops a database left by a previous start only if it answers on its port', async () => {
    const server = createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const database = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
    const exited = new Promise((resolve) => database.once('exit', resolve));
    const pidFile = join(root, 'backend/.local-db/postmaster.pid');
    const write = (listeningOn) =>
      writeFileSync(pidFile, `${database.pid}\ndata\n0\n${listeningOn}\n`);
    mkdirSync(join(root, 'backend/.local-db'), { recursive: true });
    messages.length = 0;

    write('');
    await system.stopLeftoverDatabase();
    await new Promise((resolve) => server.close(resolve));
    write(port);
    await system.stopLeftoverDatabase();
    assert.deepEqual(messages, []);
    assert.equal(database.exitCode ?? database.signalCode, null);

    await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
    await system.stopLeftoverDatabase();
    await exited;
    await new Promise((resolve) => server.close(resolve));

    assert.deepEqual(messages, [
      'Stopping the embedded PostgreSQL left running by a previous start...',
    ]);
  });

  it('waits for the user to interrupt', async () => {
    const interrupted = system.interrupted;
    process.emit('SIGINT');

    await interrupted;
    assert.equal(system.interrupted, interrupted);
  });
});
