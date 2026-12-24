import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';

const envPath = path.resolve(process.cwd(), '.env.local');

function readEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return vars;
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8').trim();
}

async function main() {
  const env = readEnvFile(envPath);
  const publicKey = env.VITE_VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY || process.env.VAPID_PRIVATE_KEY;

  if (!publicKey || !privateKey) {
    console.error('Missing VAPID keys. Run "npm run push:vapid" first.');
    process.exit(1);
  }

  const arg = process.argv[2];
  let rawSub = '';

  if (arg) {
    const maybePath = path.resolve(process.cwd(), arg);
    if (fs.existsSync(maybePath) && fs.statSync(maybePath).isFile()) {
      rawSub = fs.readFileSync(maybePath, 'utf8').trim();
    } else {
      rawSub = arg.trim();
    }
  } else {
    rawSub = await readStdin();
    if (!rawSub) {
      const defaultPath = path.resolve(process.cwd(), '.tmp-push-sub.json');
      if (fs.existsSync(defaultPath)) {
        rawSub = fs.readFileSync(defaultPath, 'utf8').trim();
      }
    }
  }

  if (!rawSub) {
    console.error('Usage:');
    console.error('  npm run push:test -- .tmp-push-sub.json');
    console.error('  npm run push:test -- \'<subscription-json>\'');
    console.error('  pbpaste | npm run push:test');
    process.exit(1);
  }

  let subscription;
  try {
    subscription = JSON.parse(rawSub);
  } catch (err) {
    console.error('Could not parse PushSubscription JSON:', err.message);
    process.exit(1);
  }

  if (!subscription || !subscription.endpoint) {
    console.error('Invalid PushSubscription JSON: missing "endpoint" field.');
    process.exit(1);
  }

  webpush.setVapidDetails('mailto:kristance-test@example.com', publicKey, privateKey);

  const payload = JSON.stringify({
    title: 'Kristance',
    body: 'Remote push worked!',
  });

  try {
    const result = await webpush.sendNotification(subscription, payload);
    console.log(`Push sent! HTTP status: ${result.statusCode}`);
    console.log(`Endpoint host: ${new URL(subscription.endpoint).host}`);
  } catch (err) {
    console.error('Push failed.');
    if (err && typeof err.statusCode === 'number') {
      console.error(`HTTP status: ${err.statusCode}`);
    }
    if (err && err.body) {
      console.error(`Details: ${err.body}`);
    } else {
      console.error(err?.message || err);
    }
    process.exit(1);
  }
}

main();
