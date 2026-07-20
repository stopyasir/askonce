'use strict';
/**
 * Danger classification: given a shell command or a file path, decide whether
 * it is destructive/sensitive according to the (user-editable) config.
 *
 * Pure functions, no I/O, trivially unit-testable.
 */

// Minimal, dependency-free glob -> RegExp. Supports **, *, ? and is anchored.
// ** matches across path separators; * matches within a segment.
function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        // ** -> match anything including '/'
        re += '.*';
        i++;
        // swallow a following slash so '**/x' also matches a bare 'x'
        if (glob[i + 1] === '/') i++;
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if ('\\^$.|+()[]{}'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  return new RegExp('^' + re + '$');
}

// Compile a config's command patterns once. Invalid regexes are skipped so one
// bad user-entered pattern can't break the whole engine.
function compileCommandPatterns(config) {
  const out = [];
  for (const p of config.danger.commandPatterns || []) {
    try {
      out.push({ label: p.label || p.re, re: new RegExp(p.re, 'i') });
    } catch (e) {
      // skip invalid pattern
    }
  }
  return out;
}

// Returns { dangerous, reasons: [label,...] } for a shell command string.
function classifyCommand(command, config) {
  const reasons = [];
  if (typeof command === 'string' && command.length) {
    for (const p of compileCommandPatterns(config)) {
      if (p.re.test(command)) reasons.push(p.label);
    }
  }
  return { dangerous: reasons.length > 0, reasons };
}

// Does a file path hit a protected glob?
function isProtectedPath(filePath, config) {
  if (!config.settings.protectSecrets) return { dangerous: false, reasons: [] };
  if (typeof filePath !== 'string' || !filePath.length) return { dangerous: false, reasons: [] };
  const reasons = [];
  for (const glob of config.danger.protectedPaths || []) {
    let rx;
    try {
      rx = globToRegExp(glob);
    } catch (e) {
      continue;
    }
    // Match against the full path and the basename so '**/.env' catches
    // both '/a/b/.env' and a bare '.env'.
    const base = filePath.split('/').pop();
    if (rx.test(filePath) || rx.test(base)) {
      reasons.push(`Sensitive path (${glob})`);
    }
  }
  return { dangerous: reasons.length > 0, reasons };
}

module.exports = { globToRegExp, compileCommandPatterns, classifyCommand, isProtectedPath };
