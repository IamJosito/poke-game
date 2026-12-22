// Everything dev.mjs does to the machine, kept apart so the tests can replace it
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const REPOSITORY = fileURLToPath(new URL('..', import.meta.url));

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const connects = (port, host) =>
  new Promise((resolve) => {
    const socket = createConnection({ port, host });
    const finish = (connected) => {
      socket.destroy();
      resolve(connected);
    };
    socket.setTimeout(1000, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });

// postmaster.pid holds the process id in its first line and the port in the fourth
const readPidFile = (path) => {
  if (!existsSync(path)) return null;
  const lines = readFileSync(path, 'utf8').split('\n');
  return { pid: Number(lines[0]), port: Number(lines[3]) };
};

export function createSystem({ root = REPOSITORY, log = console.log } = {}) {
  const windows = process.platform === 'win32';

  const launch = (command, dir, stdio) =>
    // A shell finds npm.cmd and gradlew.bat; outside Windows, a group lets us stop the whole tree
    spawn(command, { cwd: join(root, dir), shell: true, stdio, detached: !windows });

  const exitOf = (child) =>
    new Promise((resolve) => {
      child.once('error', () => resolve(1));
      child.once('exit', (code) => resolve(code ?? 1));
    });

  const killTree = async (child) => {
    if (child.exitCode !== null || child.signalCode !== null) return;

    if (windows) {
      await exitOf(spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' }));
    } else {
      process.kill(-child.pid, 'SIGTERM');
    }
  };

  const pidFile = join(root, 'backend/.local-db/postmaster.pid');
  let interrupted;

  return {
    windows,
    log,
    sleep,
    exists: (path) => existsSync(join(root, path)),

    get interrupted() {
      interrupted ??= new Promise((resolve) => {
        process.on('SIGINT', resolve);
        process.on('SIGTERM', resolve);
      });
      return interrupted;
    },

    run(command, dir, { quiet = false } = {}) {
      return exitOf(launch(command, dir, quiet ? 'ignore' : 'inherit'));
    },

    start(command, dir, { stdio = ['ignore', 'inherit', 'inherit'] } = {}) {
      const child = launch(command, dir, stdio);
      const exited = exitOf(child);
      return {
        exited,
        async stop() {
          await killTree(child);
          await exited;
        },
      };
    },

    async isPortFree(port) {
      const used = await Promise.all([connects(port, '127.0.0.1'), connects(port, '::1')]);
      return !used.includes(true);
    },

    async isUp(url) {
      try {
        return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok;
      } catch {
        return false;
      }
    },

    // Gradle kills the API without letting it close PostgreSQL, which would stay running
    async stopEmbeddedDatabase({ graceMs = 5000 } = {}) {
      for (let waited = 0; waited < graceMs; waited += 100) {
        if (!existsSync(pidFile)) return;
        await sleep(100);
      }
      const pid = readPidFile(pidFile)?.pid;
      if (pid > 0 && isAlive(pid)) {
        log('Stopping the embedded PostgreSQL...');
        process.kill(pid, 'SIGINT');
      }
    },

    // Closing the terminal skips the stop above, and the next PostgreSQL cannot use .local-db
    async stopLeftoverDatabase({ timeoutMs = 5000 } = {}) {
      const { pid, port } = readPidFile(pidFile) ?? {};
      // After a reboot another program can have that pid, so it also has to answer on its port
      if (!(pid > 0 && port > 0 && isAlive(pid)) || (await this.isPortFree(port))) return;

      log('Stopping the embedded PostgreSQL left running by a previous start...');
      process.kill(pid, 'SIGINT');
      for (let waited = 0; waited < timeoutMs && isAlive(pid); waited += 100) await sleep(100);
    },
  };
}
