const os = require('os');
const { createRepl } = require('./repl');

const state = {
  cwd: os.homedir(),
  printCwd() {
    console.log(`You are currently in ${state.cwd}`);
  },
};

process.on('SIGINT', () => {
  console.log('\nThank you for using Data Processing CLI!');
  process.exit(0);
});

console.log('Welcome to Data Processing CLI!');
state.printCwd();

const { prompt } = createRepl(state);
prompt();
