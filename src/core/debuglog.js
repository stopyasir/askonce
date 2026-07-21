'use strict';
/**
 * Opt-in debug capture. When ASKONCE_LOG is set to a file path, the engine
 * appends one JSON line per hook invocation recording the raw payload it
 * received and the decision it made. This is how we diagnose a new agent: run
 * it with ASKONCE_LOG=/tmp/askonce.log and read exactly what the agent sent
 * (tool_name, tool_input shape, event name), then fix any mismatch in one pass.
 */
const fs = require('fs');

function log(entry) {
  const file = process.env.ASKONCE_LOG;
  if (!file) return;
  try {
    fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
  } catch (e) {
    // never let logging break the hook
  }
}

module.exports = { log };
