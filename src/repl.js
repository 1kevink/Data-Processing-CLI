const readline = require('readline');
const { cmdUp, cmdCd, cmdLs } = require('./navigation');
const { csvToJson } = require('./commands/csvToJson');
const { jsonToCsv } = require('./commands/jsonToCsv');
const { count } = require('./commands/count');
const { hash } = require('./commands/hash');
const { hashCompare } = require('./commands/hashCompare');
const { encrypt } = require('./commands/encrypt');
const { decrypt } = require('./commands/decrypt');
const { logStats } = require('./commands/logStats');

function createRepl(state) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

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
        await cmdUp(state);
        break;
      case 'cd':
        await cmdCd(args, state);
        break;
      case 'ls':
        await cmdLs(state);
        break;
      case 'csv-to-json':
        await csvToJson(args, state);
        break;
      case 'json-to-csv':
        await jsonToCsv(args, state);
        break;
      case 'count':
        await count(args, state);
        break;
      case 'hash':
        await hash(args, state);
        break;
      case 'hash-compare':
        await hashCompare(args, state);
        break;
      case 'encrypt':
        await encrypt(args, state);
        break;
      case 'decrypt':
        await decrypt(args, state);
        break;
      case 'log-stats':
        await logStats(args, state);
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

  return { prompt, rl };
}

module.exports = { createRepl };
