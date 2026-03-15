const crypto = require('crypto');
const fs = require('fs');
const { pipeline } = require('stream/promises');
const { Writable } = require('stream');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

const SALT_LEN = 16;
const IV_LEN = 12;
const AUTH_TAG_LEN = 16;
const KEY_LEN = 32;
const PBKDF2_ITERATIONS = 100000;

async function encrypt(args, state) {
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
    const salt = crypto.randomBytes(SALT_LEN);
    const iv = crypto.randomBytes(IV_LEN);
    const key = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LEN, 'sha256');

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const readStream = fs.createReadStream(inputPath);
    const writeStream = fs.createWriteStream(outputPath);

    await new Promise((resolve, reject) => {
      writeStream.write(Buffer.concat([salt, iv]), (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    const authTagWriter = new Writable({
      write(chunk, encoding, callback) {
        writeStream.write(chunk, encoding, callback);
      },
      final(callback) {
        const authTag = cipher.getAuthTag();
        writeStream.write(authTag, (err) => {
          if (err) return callback(err);
          writeStream.end(callback);
        });
      },
    });

    await pipeline(readStream, cipher, authTagWriter);
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { encrypt };
