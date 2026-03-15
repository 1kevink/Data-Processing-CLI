const { parentPort } = require('worker_threads');

parentPort.on('message', (msg) => {
  parentPort.postMessage({ type: 'result', data: null });
});
