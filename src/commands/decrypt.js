const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

const SALT_LEN = 16;
const IV_LEN = 12;
const AUTH_TAG_LEN = 16;
const KEY_LEN = 32;
const PBKDF2_ITERATIONS = 100000;

function createDecryptTransform(salt, iv, authTag, password) {
  const key = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LEN, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  return new Transform({
    transform(chunk, encoding, callback) {
      try {
        this.push(decipher.update(chunk));
        callback();
      } catch (err) {
        callback(err);
      }
    },
    flush(callback) {
      try {
        this.push(decipher.final());
        callback();
      } catch (err) {
        callback(err);
      }
    },
  });
}

async function decrypt(args, state) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(state.cwd, parsed.input) : null;
  const outputPath = parsed.output ? resolvePath(state.cwd, parsed.output) : null;
  const password = parsed.password;

  if (!inputPath || !outputPath || !password) {
    console.log('Invalid input');
    return;
  }

  try {
    await fs.promises.access(inputPath);
  } catch {
    console.log('Operation failed');
    return;
  }

  try {
    const stat = await fs.promises.stat(inputPath);
    const headerLen = SALT_LEN + IV_LEN;
    if (stat.size < headerLen + AUTH_TAG_LEN) {
      console.log('Operation failed');
      return;
    }

    const fd = await fs.promises.open(inputPath, 'r');
    const header = Buffer.alloc(headerLen);
    await fd.read(header, 0, headerLen, 0);
    const authTag = Buffer.alloc(AUTH_TAG_LEN);
    await fd.read(authTag, 0, AUTH_TAG_LEN, stat.size - AUTH_TAG_LEN);
    await fd.close();

    const salt = header.subarray(0, SALT_LEN);
    const iv = header.subarray(SALT_LEN, headerLen);

    const readStream = fs.createReadStream(inputPath, {
      start: headerLen,
      end: stat.size - AUTH_TAG_LEN - 1,
    });
    const writeStream = fs.createWriteStream(outputPath);
    const transform = createDecryptTransform(salt, iv, authTag, password);

    await pipeline(readStream, transform, writeStream);
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { decrypt };