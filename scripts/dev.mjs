// Runs or tests the whole project locally: `npm start` and `npm test` in the repository root
import { pathToFileURL } from 'node:url';
import { createSystem } from './system.mjs';

const API = { name: 'API', port: 8080, url: 'http://127.0.0.1:8080/health' };
const WEB = { name: 'frontend', port: 4200, url: 'http://localhost:4200' };

// The first Gradle run downloads everything, so it can take several minutes
const READY_TIMEOUT_MS = 10 * 60 * 1000;
const POLL_MS = 1000;

export const USAGE = `Usage, from the repository root:

  npm start              Start the database, the API and the frontend. Ctrl+C stops them.
  npm run start:docker   The same with the PostgreSQL from Docker Compose (needs .env)
  npm test               Run the frontend, backend and script checks`;

export function parseArgs(argv) {
  const options = argv.filter((arg) => arg.startsWith('-'));
  const commands = argv.filter((arg) => !arg.startsWith('-'));

  if (options.includes('--help') || options.includes('-h')) {
    return { command: 'help', docker: false };
  }

  const unknown = options.find((option) => option !== '--docker');
  if (unknown) throw new Error(`Unknown option: ${unknown}`);
  if (commands.length > 1) throw new Error(`Unexpected argument: ${commands[1]}`);

  const command = commands[0] ?? 'start';
  if (!['start', 'test', 'help'].includes(command)) throw new Error(`Unknown command: ${command}`);

  const docker = options.includes('--docker');
  if (docker && command !== 'start') throw new Error('--docker only applies to start');

  return { command, docker };
}

export const gradle = (windows, args) =>
  `${windows ? '.\\gradlew.bat' : 'sh ./gradlew'} ${args} --console=plain`;

async function requireTool(system, command, message) {
  if ((await system.run(command, '.', { quiet: true })) !== 0) throw new Error(message);
}

async function installFrontend(system) {
  if (system.exists('frontend/node_modules')) return;

  system.log('Installing frontend dependencies...');
  if ((await system.run('npm ci', 'frontend')) !== 0) throw new Error('npm ci failed');
}

async function test(system) {
  await requireTool(system, 'java -version', 'Java not found. Install JDK 21.');
  await installFrontend(system);

  const checks = [
    { name: 'frontend', command: 'npm run check', dir: 'frontend' },
    { name: 'backend', command: gradle(system.windows, 'check'), dir: 'backend' },
    { name: 'scripts', command: 'node --test "scripts/*.spec.mjs"', dir: '.' },
  ];

  const results = [];
  for (const check of checks) {
    system.log(`\n=== Checking ${check.name} ===`);
    results.push({ name: check.name, passed: (await system.run(check.command, check.dir)) === 0 });
  }

  system.log('\n=== Summary ===');
  for (const { name, passed } of results) system.log(`${passed ? 'PASS' : 'FAIL'}  ${name}`);

  return results.every((result) => result.passed) ? 0 : 1;
}

/** Resolves to true once the service answers, or to false if the user stops the script first */
async function waitUntilUp(system, service, process) {
  let exitCode;
  let interrupted = false;
  process.exited.then((code) => (exitCode = code));
  system.interrupted.then(() => (interrupted = true));

  for (let waited = 0; waited < READY_TIMEOUT_MS; waited += POLL_MS) {
    const up = await system.isUp(service.url);
    if (interrupted) return false;
    if (exitCode !== undefined) {
      throw new Error(`The ${service.name} stopped with exit code ${exitCode}`);
    }
    if (up) return true;
    await system.sleep(POLL_MS);
  }

  throw new Error(`The ${service.name} did not answer at ${service.url}`);
}

async function start(system, { docker }) {
  await requireTool(system, 'java -version', 'Java not found. Install JDK 21.');

  if (docker) {
    await requireTool(system, 'docker compose version', 'Docker Compose not found.');
    if (!system.exists('.env')) {
      throw new Error('Missing .env: copy .env.example to .env and fill it in.');
    }
  }

  for (const { name, port } of [API, WEB]) {
    if (!(await system.isPortFree(port))) {
      throw new Error(`Port ${port} is already in use. Stop that process to start the ${name}.`);
    }
  }

  // With the API port free, a database still running in .local-db belongs to no one
  if (!docker) await system.stopLeftoverDatabase();

  await installFrontend(system);

  const running = [];
  try {
    if (docker) {
      system.log('Starting PostgreSQL with Docker Compose...');
      if ((await system.run('docker compose up -d --wait db', '.')) !== 0) {
        throw new Error('Could not start the database');
      }
    }

    system.log(`Starting the API${docker ? '' : ' with an embedded PostgreSQL'}...`);
    const api = system.start(gradle(system.windows, docker ? 'run' : 'runLocal'), 'backend');
    running.push(api);
    if (!(await waitUntilUp(system, API, api))) return 0;

    system.log('Starting the frontend...');
    const web = system.start('npm start', 'frontend');
    running.push(web);
    if (!(await waitUntilUp(system, WEB, web))) return 0;

    system.log(`
Ready. Press Ctrl+C to stop everything.
  Frontend   ${WEB.url}/pokedex
  API        ${API.url}
  Database   ${docker ? 'localhost:5432 (Docker Compose)' : 'embedded, stored in backend/.local-db'}
`);

    const stopped = await Promise.race([
      system.interrupted.then(() => null),
      api.exited.then((code) => `The API stopped with exit code ${code}`),
      web.exited.then((code) => `The frontend stopped with exit code ${code}`),
    ]);
    if (stopped) throw new Error(stopped);
    return 0;
  } finally {
    system.log('Stopping...');
    for (const process of running.reverse()) await process.stop();
    if (docker) await system.run('docker compose stop db', '.');
    else await system.stopEmbeddedDatabase();
  }
}

export async function main(argv, system) {
  try {
    const { command, docker } = parseArgs(argv);
    if (command === 'help') {
      system.log(USAGE);
      return 0;
    }
    return command === 'test' ? await test(system) : await start(system, { docker });
  } catch (error) {
    system.log(`Error: ${error.message}`);
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exit(await main(process.argv.slice(2), createSystem()));
}
