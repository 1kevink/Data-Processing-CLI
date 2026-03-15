const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

const SUPPORTED_ALGORITHMS = ['sha256', 'md5', 'sha512'];

async function hash(args, state) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(state.cwd, parsed.input) : null;

  if (!inputPath) {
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
  } catch {
    console.log('Operation failed');
    return;
  }

  try {
    const hashStream = crypto.createHash(algorithm);
    const readStream = fs.createReadStream(inputPath);
    await pipeline(readStream, hashStream);
    const digest = hashStream.digest('hex');

    console.log(`${algorithm}: ${digest}`);

    const hasSave = /--save(?:\s|$)/.test(args);
    if (hasSave) {
      const outputPath = `${inputPath}.${algorithm}`;
      await fs.promises.writeFile(outputPath, `${algorithm}: ${digest}\n`, 'utf8');
    }

    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { hash };
