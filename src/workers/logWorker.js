const fs = require('fs');
const { parentPort } = require('worker_threads');

function getStatusClass(code) {
  const n = parseInt(code, 10);
  if (n >= 200 && n < 300) return '2xx';
  if (n >= 300 && n < 400) return '3xx';
  if (n >= 400 && n < 500) return '4xx';
  if (n >= 500 && n < 600) return '5xx';
  return null;
}

function parseLogLine(line) {
  const parts = line.trim().split(/\s+/);
  if (parts.length < 7) return null;
  const [timestamp, level, service, statusCode, responseTimeMs, method, ...pathParts] = parts;
  const path = pathParts.join(' ');
  const statusClass = getStatusClass(statusCode);
  if (!statusClass) return null;
  const responseTime = parseInt(responseTimeMs, 10);
  if (isNaN(responseTime)) return null;
  return { level, statusClass, path, responseTime };
}

function processChunk(content) {
  const lines = content.split(/\r?\n/).filter((l) => l.trim());
  const result = {
    total: 0,
    levels: {},
    status: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
    pathCounts: {},
    responseTimeSum: 0,
  };

  for (const line of lines) {
    const parsed = parseLogLine(line);
    if (!parsed) continue;

    result.total++;
    result.levels[parsed.level] = (result.levels[parsed.level] || 0) + 1;
    result.status[parsed.statusClass] = (result.status[parsed.statusClass] || 0) + 1;
    result.pathCounts[parsed.path] = (result.pathCounts[parsed.path] || 0) + 1;
    result.responseTimeSum += parsed.responseTime;
  }

  return result;
}

parentPort.on('message', async (msg) => {
  const { filePath, start, end } = msg;
  try {
    const stream = fs.createReadStream(filePath, { start, end });
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const content = Buffer.concat(chunks).toString('utf8');
    const stats = processChunk(content);
    parentPort.postMessage({ type: 'result', data: stats });
  } catch (err) {
    parentPort.postMessage({ type: 'error', error: err.message });
  }
});
