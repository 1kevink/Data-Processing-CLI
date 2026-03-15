const path = require('path');
const fs = require('fs');
const { resolvePath } = require('./utils/pathResolver');

async function cmdUp(state) {
  const parent = path.dirname(state.cwd);
  if (parent === state.cwd) return;
  state.cwd = parent;
  state.printCwd();
}

async function cmdCd(args, state) {
  const dir = args.trim();
  if (!dir) {
    console.log('Invalid input');
    return;
  }
  const targetPath = resolvePath(state.cwd, dir);
  try {
    const stat = await fs.promises.stat(targetPath);
    if (!stat.isDirectory()) {
      console.log('Operation failed');
      return;
    }
    state.cwd = targetPath;
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

async function cmdLs(state) {
  try {
    const entries = await fs.promises.readdir(state.cwd, { withFileTypes: true });
    const folders = entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
    const files = entries.filter((e) => e.isFile()).sort((a, b) => a.name.localeCompare(b.name));
    for (const e of folders) console.log(`${e.name}    [folder]`);
    for (const e of files) console.log(`${e.name}    [file]`);
    state.printCwd();
  } catch {
    console.log('Operation failed');
  }
}

module.exports = { cmdUp, cmdCd, cmdLs };
