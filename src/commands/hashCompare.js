const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

const SUPPORTED_ALGORITHMS = ['sha256', 'md5', 'sha512'];

async function hashCompare(args, state) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(state.cwd, parsed.input) : null;
  const hashPath = parsed.hash ? resolvePath(state.cwd, parsed.hash) : null;

  if (!inputPath || !hashPath) {
    console.log('Invalid input');
    return;
  }

  const algorithm = (parsed.algorithm || 'sha256').toLowerCase();
  if (!SUPPORTED_ALGORITHMS.includes(algorithm)) {
    console.log('Operation failed');
    return;
  }

  try {
    await fs.promises.access(inputPath);
    await fs.promises.access(hashPath);
  } catch {
    console.log('Operation failed');
    return;
  }

  try {
    const hashStream = crypto.createHash(algorithm);
    const readStream = fs.createReadStream(inputPath);
    await pipeline(readStream, hashStream);
    const digest = hashStream.digest('hex');

    const expectedContent = await fs.promises.readFile(hashPath, 'utf8');
    const parts = expectedContent.trim().split(/:\s*/);
    const expectedHash = (parts[parts.length - 1] || '').trim();
    const expectedNormalized = expectedHash.toLowerCase();
    const digestNormalized = digest.toLowerCase();

    if (expectedNormalized === digestNormalized) {
      console.log('OK');
    } else {
      console.log('MISMATCH');
    }

    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { hashCompare };
