import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gradle, main, parseArgs } from './dev.mjs';

const never = new Promise(() => {});

/** A machine that records what the script asks of it instead of doing it */
function fakeSystem({
  failing = [],
  missing = [],
  busyPorts = [],
  down = [],
  exits = {},
  interrupt = 'when-ready',
  windows = false,
} = {}) {
  const trace = [];
  let stopByUser;
  const interrupted = new Promise((resolve) => (stopByUser = resolve));
  if (interrupt === 'immediately') stopByUser();

  return {
    trace,
    windows,
    interrupted,
    log(message) {
      trace.push(`log: ${message}`);
      if (interrupt === 'when-ready' && message.includes('Ready.')) stopByUser();
    },
    exists: (path) => !missing.includes(path),
    async run(command, dir) {
      trace.push(`run [${dir}]: ${command}`);
      return failing.includes(command) ? 1 : 0;
    },
    start(command, dir) {
      trace.push(`start [${dir}]: ${command}`);
      return {
        exited: command in exits ? Promise.resolve(exits[command]) : never,
        stop: async () => void trace.push(`stop: ${command}`),
      };
    },
    isPortFree: async (port) => !busyPorts.includes(port),
    isUp: async (url) => !down.includes(url),
    sleep: async () => {},
    stopLeftoverDatabase: async () => void trace.push('stop leftover database'),
    stopEmbeddedDatabase: async () => void trace.push('stop embedded database'),
  };
}

const scenario = async (t, argv, options) => {
  const system = fakeSystem(options);
  const code = await main(argv, system);
  t.assert.snapshot({ code, trace: system.trace });
};

describe('parseArgs', () => {
  it('starts by default', () => {
    assert.deepEqual(parseArgs([]), { command: 'start', docker: false });
    assert.deepEqual(parseArgs(['--docker']), { command: 'start', docker: true });
  });

  it('accepts the help flags', () => {
    assert.equal(parseArgs(['--help']).command, 'help');
    assert.equal(parseArgs(['-h']).command, 'help');
  });

  it('rejects what it does not understand', () => {
    assert.throws(() => parseArgs(['deploy']), /Unknown command: deploy/);
    assert.throws(() => parseArgs(['--fast']), /Unknown option: --fast/);
    assert.throws(() => parseArgs(['start', 'test']), /Unexpected argument: test/);
    assert.throws(() => parseArgs(['test', '--docker']), /only applies to start/);
  });
});

describe('gradle', () => {
  it('uses the wrapper of each platform', () => {
    assert.equal(gradle(true, 'check'), '.\\gradlew.bat check --console=plain');
    assert.equal(gradle(false, 'check'), 'sh ./gradlew check --console=plain');
  });
});

describe('main', () => {
  it('shows the usage', (t) => scenario(t, ['help']));

  it('reports a wrong command', (t) => scenario(t, ['deploy']));

  it('starts everything with the embedded database', (t) => scenario(t, []));

  it('starts everything with the Docker database', (t) => scenario(t, ['--docker']));

  it('installs the frontend dependencies when missing', (t) =>
    scenario(t, [], { missing: ['frontend/node_modules'] }));

  it('stops if the dependencies cannot be installed', (t) =>
    scenario(t, [], { missing: ['frontend/node_modules'], failing: ['npm ci'] }));

  it('needs Java', (t) => scenario(t, [], { failing: ['java -version'] }));

  it('needs Docker Compose for --docker', (t) =>
    scenario(t, ['--docker'], { failing: ['docker compose version'] }));

  it('needs .env for --docker', (t) => scenario(t, ['--docker'], { missing: ['.env'] }));

  it('does not start over a busy port', (t) => scenario(t, [], { busyPorts: [4200] }));

  it('stops if the Docker database fails', (t) =>
    scenario(t, ['--docker'], { failing: ['docker compose up -d --wait db'] }));

  it('stops if the API dies while starting', (t) =>
    scenario(t, [], {
      down: ['http://127.0.0.1:8080/health'],
      exits: { 'sh ./gradlew runLocal --console=plain': 1 },
    }));

  it('gives up if the API never answers', (t) =>
    scenario(t, [], { down: ['http://127.0.0.1:8080/health'] }));

  it('can be stopped while the API starts', (t) =>
    scenario(t, [], { interrupt: 'immediately' }));

  it('can be stopped while the frontend starts', async () => {
    const system = fakeSystem({ interrupt: 'never' });
    let stop;
    system.interrupted = new Promise((resolve) => (stop = resolve));
    system.isUp = async (url) => {
      if (url.endsWith('/health')) return true;
      stop();
      await system.interrupted;
      return false;
    };

    assert.equal(await main([], system), 0);
    assert.ok(system.trace.includes('stop: npm start'));
  });

  it('stops everything if the frontend dies later', (t) => {
    let die;
    const system = fakeSystem({ interrupt: 'never' });
    const start = system.start;
    system.start = (command, dir) => {
      const process = start(command, dir);
      if (command === 'npm start') process.exited = new Promise((resolve) => (die = resolve));
      return process;
    };
    const log = system.log;
    system.log = (message) => {
      log(message);
      if (message.includes('Ready.')) die(3);
    };

    return main([], system).then((code) => t.assert.snapshot({ code, trace: system.trace }));
  });

  it('runs every check', (t) => scenario(t, ['test'], { windows: true }));

  it('keeps checking after a failure and reports it', (t) =>
    scenario(t, ['test'], { failing: ['npm run check'] }));
});
