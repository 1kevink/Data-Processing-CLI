const readline = require('readline');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Transform, Writable } = require('stream');

let cwd = os.homedir();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function printCwd() {
  console.log(`You are currently in ${cwd}`);
}

function resolvePath(inputPath) {
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(cwd, inputPath);
}

async function cmdUp() {
  const parent = path.dirname(cwd);
  if (parent === cwd) return;
  cwd = parent;
  printCwd();
}

async function cmdCd(args) {
  const dir = args.trim();
  if (!dir) {
    console.log('Invalid input');
    return;
  }
  const targetPath = resolvePath(dir);
  try {
    const stat = await fs.promises.stat(targetPath);
    if (!stat.isDirectory()) {
      console.log('Operation failed');
      return;
    }
    cwd = targetPath;
    printCwd();
  } catch {
    console.log('Operation failed');
  }
}

async function cmdLs() {
  try {
    const entries = await fs.promises.readdir(cwd, { withFileTypes: true });
    const folders = entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
    const files = entries.filter((e) => e.isFile()).sort((a, b) => a.name.localeCompare(b.name));
    for (const e of folders) console.log(`${e.name}    [folder]`);
    for (const e of files) console.log(`${e.name}    [file]`);
    printCwd();
  } catch {
    console.log('Operation failed');
  }
}

function parseArgs(argsStr) {
  const result = {};
  const regex = /--(\w+)\s+(\S+)/g;
  let m;
  while ((m = regex.exec(argsStr)) !== null) {
    result[m[1]] = m[2];
  }
  return result;
}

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

async function cmdJsonToCsv(args) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(parsed.input) : null;
  const outputPath = parsed.output ? resolvePath(parsed.output) : null;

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

  return new Promise((resolve) => {
    const readStream = fs.createReadStream(inputPath);
    const transform = jsonToCsvTransform();
    const writeStream = fs.createWriteStream(outputPath);

    const pipeline = readStream.pipe(transform).pipe(writeStream);

    pipeline.on('finish', () => {
      printCwd();
      resolve();
    });
    pipeline.on('error', () => {
      console.log('Operation failed');
      resolve();
    });
  });
}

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
      transform.counts = counts;
      callback();
    },
  });
  transform.counts = counts;
  return transform;
}

async function cmdCount(args) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(parsed.input) : null;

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

  return new Promise((resolve) => {
    const readStream = fs.createReadStream(inputPath);
    const transform = countTransform();
    const sink = new Writable({
      write(chunk, encoding, callback) {
        callback();
      },
    });

    readStream.pipe(transform).pipe(sink);

    sink.on('finish', () => {
      const { lines, words, characters } = transform.counts;
      console.log(`Lines: ${lines}`);
      console.log(`Words: ${words}`);
      console.log(`Characters: ${characters}`);
      printCwd();
      resolve();
    });
    readStream.on('error', () => {
      console.log('Operation failed');
      resolve();
    });
    transform.on('error', () => {
      console.log('Operation failed');
      resolve();
    });
  });
}

async function cmdCsvToJson(args) {
  const parsed = parseArgs(args);
  const inputPath = parsed.input ? resolvePath(parsed.input) : null;
  const outputPath = parsed.output ? resolvePath(parsed.output) : null;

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

  return new Promise((resolve) => {
    const readStream = fs.createReadStream(inputPath);
    const transform = csvToJsonTransform();
    const writeStream = fs.createWriteStream(outputPath);

    const pipeline = readStream.pipe(transform).pipe(writeStream);

    pipeline.on('finish', () => {
      printCwd();
      resolve();
    });
    pipeline.on('error', () => {
      console.log('Operation failed');
      resolve();
    });
  });
}

async function processCommand(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  const firstSpace = trimmed.indexOf(' ');
  const command = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const args = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1);

  switch (command) {
    case '.exit':
      console.log('Thank you for using Data Processing CLI!');
      rl.close();
      process.exit(0);
      break;
    case 'up':
      await cmdUp();
      break;
    case 'cd':
      await cmdCd(args);
      break;
    case 'ls':
      await cmdLs();
      break;
    case 'csv-to-json':
      await cmdCsvToJson(args);
      break;
    case 'json-to-csv':
      await cmdJsonToCsv(args);
      break;
    case 'count':
      await cmdCount(args);
      break;
    default:
      console.log('Invalid input');
  }
}

function prompt() {
  rl.question('> ', async (line) => {
    await processCommand(line);
    if (line?.trim() !== '.exit') prompt();
  });
}

process.on('SIGINT', () => {
  console.log('\nThank you for using Data Processing CLI!');
  process.exit(0);
});

console.log('Welcome to Data Processing CLI!');
printCwd();
prompt();
