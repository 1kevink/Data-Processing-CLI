function parseArgs(argsStr) {
  const result = {};
  const regex = /--(\w+)\s+(\S+)/g;
  let m;
  while ((m = regex.exec(argsStr)) !== null) {
    result[m[1]] = m[2];
  }
  return result;
}

module.exports = { parseArgs };
