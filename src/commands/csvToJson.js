const fs = require('fs');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

function csvToJsonTransform() {
  let headers = null;
  const rows = [];
  let buffer = '';

  return new Transform({
    transform(chunk, encoding, callback) {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.trim() === '') continue;
        const values = line.split(',').map((s) => s.trim());
        if (headers === null) {
          headers = values;
        } else {
          const obj = {};
          headers.forEach((h, i) => {
            obj[h] = values[i] ?? '';
          });
          rows.push(obj);
        }
      }
      callback();
    },
    flush(callback) {
      if (buffer.trim()) {
        const values = buffer.split(',').map((s) => s.trim());
        if (headers === null) {
          headers = values;
        } else {
          const obj = {};
          headers.forEach((h, i) => {
            obj[h] = values[i] ?? '';
          });
          rows.push(obj);
        }
      }
      this.push(JSON.stringify(rows, null, 2));
      callback();
    },
  });
}

async function csvToJson(args, state) {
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
    const transform = csvToJsonTransform();
    const writeStream = fs.createWriteStream(outputPath);
    await pipeline(readStream, transform, writeStream);
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { csvToJson };
