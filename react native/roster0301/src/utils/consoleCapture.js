/**
 * Console capture utility for onscreen debugging
 */

const MAX_LOGS = 500; // Keep last 500 log entries
let logs = [];
let listeners = [];

// Store original console methods
const originalConsole = {
  log: console.log,
  warn: console.warn,
  error: console.error,
  info: console.info,
};

function addLog(type, args) {
  const timestamp = new Date().toLocaleTimeString();
  const message = args.map(arg => {
    if (typeof arg === 'object') {
      try {
        return JSON.stringify(arg, null, 2);
      } catch (e) {
        return String(arg);
      }
    }
    return String(arg);
  }).join(' ');

  const logEntry = {
    id: Date.now() + Math.random(),
    type,
    timestamp,
    message,
  };

  logs.push(logEntry);

  // Keep only last MAX_LOGS entries
  if (logs.length > MAX_LOGS) {
    logs = logs.slice(-MAX_LOGS);
  }

  // Notify listeners
  listeners.forEach(listener => listener(logs));
}

// Override console methods
console.log = (...args) => {
  originalConsole.log(...args);
  addLog('log', args);
};

console.warn = (...args) => {
  originalConsole.warn(...args);
  addLog('warn', args);
};

console.error = (...args) => {
  originalConsole.error(...args);
  addLog('error', args);
};

console.info = (...args) => {
  originalConsole.info(...args);
  addLog('info', args);
};

export function getLogs() {
  return logs;
}

export function clearLogs() {
  logs = [];
  listeners.forEach(listener => listener(logs));
}

export function subscribeToLogs(listener) {
  listeners.push(listener);
  // Return unsubscribe function
  return () => {
    listeners = listeners.filter(l => l !== listener);
  };
}
