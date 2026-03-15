const fs = require('fs');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

function escapeCsvValue(val) {
  const str = String(val ?? '');
  if (/[,\n"]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function jsonToCsvTransform() {
  let buffer = '';

  return new Transform({
    transform(chunk, encoding, callback) {
      buffer += chunk.toString();
      callback();
    },
    flush(callback) {
      try {
        const data = JSON.parse(buffer);
        if (!Array.isArray(data) || data.length === 0 || typeof data[0] !== 'object' || data[0] === null) {
          callback(new Error('Invalid JSON'));
          return;
        }
        const headers = Object.keys(data[0]);
        const headerLine = headers.map(escapeCsvValue).join(',');
        const rows = data.map((obj) =>
          headers.map((h) => escapeCsvValue(obj[h])).join(',')
        );
        this.push([headerLine, ...rows].join('\n'));
      } catch {
        callback(new Error('Invalid JSON'));
        return;
      }
      callback();
    },
  });
}

async function jsonToCsv(args, state) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(state.cwd, parsed.input) : null;
  const outputPath = parsed.output ? resolvePath(state.cwd, parsed.output) : null;

  if (!inputPath || !outputPath) {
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
    const readStream = fs.createReadStream(inputPath);
    const transform = jsonToCsvTransform();
    const writeStream = fs.createWriteStream(outputPath);
    await pipeline(readStream, transform, writeStream);
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { jsonToCsv };
