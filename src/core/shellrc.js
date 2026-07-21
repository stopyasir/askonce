'use strict';
/**
 * Idempotently add/remove a PATH line in the user's shell rc, so the universal
 * shim is picked up by every new shell (and therefore every agent that shells
 * out) without the user having to remember anything. Fully reversible.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const BEGIN = '# >>> askonce shim (added automatically) >>>';
const END = '# <<< askonce shim <<<';

// Best guess at the interactive rc for the current shell.
function rcPath() {
  const shell = process.env.SHELL || '';
  const home = os.homedir();
  if (shell.includes('zsh')) return path.join(home, '.zshrc');
  if (shell.includes('bash')) {
    const bp = path.join(home, '.bashrc');
    return fs.existsSync(bp) ? bp : path.join(home, '.bash_profile');
  }
  return path.join(home, '.profile');
}

function readSafe(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (e) { return ''; }
}

// Add the block if absent. Returns { changed, file }.
function ensurePathLine(dir, file) {
  file = file || rcPath();
  const current = readSafe(file);
  if (current.includes(BEGIN) || current.includes(`"${dir}:$PATH"`)) {
    return { changed: false, file };
  }
  const block = `\n${BEGIN}\nexport PATH="${dir}:$PATH"\n${END}\n`;
  try {
    fs.appendFileSync(file, block, 'utf8');
    return { changed: true, file };
  } catch (e) {
    return { changed: false, file, error: e.message };
  }
}

// Remove the block we added. Returns { changed, file }.
function removePathLine(file) {
  file = file || rcPath();
  const current = readSafe(file);
  if (!current.includes(BEGIN)) return { changed: false, file };
  // Strip everything between BEGIN and END (inclusive), plus a leading blank line.
  const re = new RegExp('\\n?' + escapeRe(BEGIN) + '[\\s\\S]*?' + escapeRe(END) + '\\n?', 'g');
  const next = current.replace(re, '');
  try {
    fs.writeFileSync(file, next, 'utf8');
    return { changed: true, file };
  } catch (e) {
    return { changed: false, file, error: e.message };
  }
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

module.exports = { rcPath, ensurePathLine, removePathLine, BEGIN, END };
