const path = require('path');

function resolvePath(cwd, inputPath) {
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(cwd, inputPath);
}

module.exports = { resolvePath };
