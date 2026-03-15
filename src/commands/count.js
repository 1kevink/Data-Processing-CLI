const fs = require('fs');
const { Transform, Writable } = require('stream');
const { pipeline } = require('stream/promises');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

function countTransform() {
  const counts = { lines: 0, words: 0, characters: 0 };
  let prevWasWhitespace = true;

  const transform = new Transform({
    transform(chunk, encoding, callback) {
      const str = chunk.toString();
      counts.characters += str.length;

      for (let i = 0; i < str.length; i++) {
        const c = str[i];
        if (c === '\n') counts.lines++;
        const isWs = /\s/.test(c);
        if (prevWasWhitespace && !isWs) counts.words++;
        prevWasWhitespace = isWs;
      }
      callback();
    },
    flush(callback) {
      callback();
    },
  });
  transform.counts = counts;
  return transform;
}

async function count(args, state) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(state.cwd, parsed.input) : null;

  if (!inputPath) {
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
    const transform = countTransform();
    const sink = new Writable({
      write(chunk, encoding, callback) {
        callback();
      },
    });

    await pipeline(readStream, transform, sink);

    const { lines, words, characters } = transform.counts;
    console.log(`Lines: ${lines}`);
    console.log(`Words: ${words}`);
    console.log(`Characters: ${characters}`);
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { count };
