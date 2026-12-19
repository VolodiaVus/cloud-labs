// Build the first image only when it is absent; later deployments use GitHub Actions.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const repo = process.env.BOOTSTRAP_REPOSITORY;
const region = process.env.BOOTSTRAP_REGION;
const image = process.env.BOOTSTRAP_IMAGE;
const tag = process.env.BOOTSTRAP_TAG;
if (!repo || !region || !image || !/^[\w.-]{1,128}$/.test(tag || '')) throw new Error('Invalid bootstrap image configuration');
function exec(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.error) throw result.error;
  return result;
}
const existing = exec('aws', ['ecr', 'describe-images', '--region', region, '--repository-name', repo, '--image-ids', `imageTag=${tag}`]);
if (existing.status === 0) {
  console.log('Initial image already exists; skipping build.');
  process.exit(0);
}
if (!existing.stderr?.includes('ImageNotFoundException')) throw new Error(`Unable to check ECR image: ${existing.stderr || 'unknown error'}`);
const password = exec('aws', ['ecr', 'get-login-password', '--region', region]);
if (password.status !== 0) throw new Error('Unable to get ECR login token');
const registry = image.split('/')[0];
const context = exec('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
if (!process.env.DOCKER_HOST && context.status !== 0) throw new Error('Unable to determine Docker endpoint');
// An isolated config avoids altering the user's normal Docker credentials.
const temporaryConfig = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-labs-docker-'));
const env = { ...process.env, DOCKER_CONFIG: temporaryConfig, DOCKER_CONTEXT: '', DOCKER_HOST: process.env.DOCKER_HOST || context.stdout.trim() };
try {
  const auth = Buffer.from(`AWS:${password.stdout.trim()}`, 'utf8').toString('base64');
  fs.writeFileSync(path.join(temporaryConfig, 'config.json'), JSON.stringify({ auths: { [registry]: { auth } } }), { mode: 0o600 });
  const root = path.resolve(__dirname, '../..');
  for (const args of [['build', '--platform', 'linux/amd64', '-t', `${image}:${tag}`, root], ['push', `${image}:${tag}`]]) {
    const result = exec('docker', args, { stdio: 'inherit', env });
    if (result.status !== 0) throw new Error(`Docker ${args[0]} failed with status ${result.status}`);
  }
} finally {
  const resolved = path.resolve(temporaryConfig);
  if (path.dirname(resolved).toLowerCase() !== path.resolve(os.tmpdir()).toLowerCase() || !path.basename(resolved).startsWith('cloud-labs-docker-')) {
    throw new Error('Refusing to remove an unexpected temporary directory');
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}
