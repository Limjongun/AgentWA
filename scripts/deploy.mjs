import { spawnSync } from 'node:child_process';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const temporary = process.argv.slice(2).includes('--temporary');
const authArgs = temporary ? ['--temporary'] : [];
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
if (!temporary) config.ai = { binding: 'AI' };
const database = config.d1_databases[0];
const configPath = '.wrangler.deploy.json';
const cli = join(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');

function run(args, capture = false) {
  const result = spawnSync(process.execPath, [cli, ...args, ...authArgs], {
    encoding: 'utf8',
    stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Wrangler failed: ${args.slice(0, 3).join(' ')}`);
  return result.stdout;
}

function findDatabase() {
  const output = run(['d1', 'list', '--json'], true);
  const jsonStart = output.search(/^\s*\[/m);
  if (jsonStart < 0) throw new Error('Wrangler did not return a D1 database list.');
  const notice = output.slice(0, jsonStart).trim();
  if (notice) console.log(notice);
  const databases = JSON.parse(output.slice(jsonStart));
  return databases.find((entry) => entry.name === database.database_name);
}

let remote = findDatabase();
if (!remote) {
  run(['d1', 'create', database.database_name, '--location', 'apac', '--update-config=false']);
  remote = findDatabase();
}
if (!remote?.uuid) throw new Error(`Could not resolve the D1 ID for ${database.database_name}.`);
database.database_id = remote.uuid;

writeFileSync(configPath, JSON.stringify(config, null, 2), { flag: 'wx' });
try {
  run(['d1', 'migrations', 'apply', database.binding, '--config', configPath, '--remote']);
  run(['deploy', '--config', configPath, '--keep-vars']);
} finally {
  unlinkSync(configPath);
}
