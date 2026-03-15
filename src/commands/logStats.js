const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker } = require('worker_threads');
const { resolvePath } = require('../utils/pathResolver');
const { parseArgs } = require('../utils/argParser');

async function findChunkBoundaries(filePath, numChunks) {
  const stat = await fs.promises.stat(filePath);
  const fileSize = stat.size;
  if (fileSize === 0 || numChunks <= 1) {
    return [0, fileSize];
  }

  const boundaries = [0];
  const chunkSize = Math.floor(fileSize / numChunks);

  const fd = await fs.promises.open(filePath, 'r');
  const buf = Buffer.alloc(4096);

  for (let i = 1; i < numChunks; i++) {
    let targetPos = i * chunkSize;
    if (targetPos >= fileSize) {
      boundaries.push(fileSize);
      break;
    }

    await fd.read(buf, 0, Math.min(buf.length, fileSize - targetPos), targetPos);
    const slice = buf.subarray(0, fileSize - targetPos);
    const newlineIdx = slice.indexOf('\n');
    if (newlineIdx >= 0) {
      targetPos = targetPos + newlineIdx + 1;
    }
    boundaries.push(targetPos);
  }
  boundaries.push(fileSize);
  await fd.close();

  return boundaries;
}

function mergeStats(partialStats) {
  const merged = {
    total: 0,
    levels: {},
    status: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
    pathCounts: {},
    responseTimeSum: 0,
  };

  for (const stats of partialStats) {
    merged.total += stats.total;
    merged.responseTimeSum += stats.responseTimeSum;

    for (const [level, count] of Object.entries(stats.levels || {})) {
      merged.levels[level] = (merged.levels[level] || 0) + count;
    }

    for (const [cls, count] of Object.entries(stats.status || {})) {
      merged.status[cls] = (merged.status[cls] || 0) + count;
    }

    for (const [p, count] of Object.entries(stats.pathCounts || {})) {
      merged.pathCounts[p] = (merged.pathCounts[p] || 0) + count;
    }
  }

  return merged;
}

function buildOutput(merged) {
  const topPaths = Object.entries(merged.pathCounts)
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    total: merged.total,
    levels: merged.levels,
    status: merged.status,
    topPaths,
    avgResponseTimeMs: merged.total > 0
      ? Math.round((merged.responseTimeSum / merged.total) * 100) / 100
      : 0,
  };
}

async function logStats(args, state) {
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
    const numWorkers = os.cpus().length;
    const boundaries = await findChunkBoundaries(inputPath, numWorkers);

    const workerPromises = [];
    const workers = [];
    for (let i = 0; i < boundaries.length - 1; i++) {
      const start = boundaries[i];
      const end = boundaries[i + 1] - 1;
      if (start > end) continue;

      const workerPath = path.join(__dirname, '../workers/logWorker.js');
      const worker = new Worker(workerPath, { workerData: null });
      workers.push(worker);

      const promise = new Promise((resolve, reject) => {
        worker.on('message', (msg) => {
          if (msg.type === 'result') resolve(msg.data);
          else if (msg.type === 'error') reject(new Error(msg.error));
        });
        worker.on('error', reject);
        worker.postMessage({ filePath: inputPath, start, end });
      });

      workerPromises.push(promise);
    }

    const partialStats = await Promise.all(workerPromises);
    for (const w of workers) await w.terminate();
    const merged = mergeStats(partialStats);
    const output = buildOutput(merged);

    await fs.promises.writeFile(outputPath, JSON.stringify(output, null, 2), 'utf8');
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { logStats };
