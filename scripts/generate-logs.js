const fs = require('fs');
const path = require('path');

function parseArgs() {
  const args = process.argv.slice(2);
  const result = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--output' && args[i + 1]) {
      result.output = args[++i];
    } else if (args[i] === '--lines' && args[i + 1]) {
      result.lines = parseInt(args[++i], 10);
    }
  }
  return result;
}

const LEVELS = ['INFO', 'WARN', 'ERROR'];
const SERVICES = ['user-service', 'order-service', 'auth-service', 'payment-service', 'inventory-service'];
const STATUS_CODES = [200, 201, 204, 301, 302, 400, 401, 403, 404, 500, 502, 503];
const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
const PATHS = ['/api/users', '/api/orders', '/api/products', '/api/auth/login', '/api/auth/logout', '/api/payments', '/api/inventory', '/health', '/metrics'];

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateTimestamp() {
  const date = new Date(2026, 0, 1 + Math.floor(Math.random() * 28));
  date.setHours(randomInt(0, 23), randomInt(0, 59), randomInt(0, 59), randomInt(0, 999));
  return date.toISOString();
}

function generateLine() {
  const timestamp = generateTimestamp();
  const level = randomChoice(LEVELS);
  const service = randomChoice(SERVICES);
  const statusCode = randomChoice(STATUS_CODES);
  const responseTimeMs = randomInt(1, 2000);
  const method = randomChoice(METHODS);
  const pathStr = randomChoice(PATHS);
  return `${timestamp} ${level} ${service} ${statusCode} ${responseTimeMs} ${method} ${pathStr}\n`;
}

async function main() {
  const { output, lines } = parseArgs();
  if (!output || !lines || isNaN(lines)) {
    console.error('Usage: node generate-logs.js --output <path> --lines <count>');
    process.exit(1);
  }

  const dir = path.dirname(output);
  if (dir !== '.') {
    await fs.promises.mkdir(dir, { recursive: true });
  }

  const writeStream = fs.createWriteStream(output);
  for (let i = 0; i < lines; i++) {
    if (!writeStream.write(generateLine())) {
      await new Promise((resolve) => writeStream.once('drain', resolve));
    }
  }
  await new Promise((resolve) => writeStream.end(resolve));
  console.log(`Generated ${lines} log lines to ${output}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
