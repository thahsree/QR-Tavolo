'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const COMPOSE_FILE = path.join(REPO_ROOT, 'docker-compose.yml');

function log(message) {
  process.stdout.write(`[docker] ${message}\n`);
}

function fail(message, details) {
  process.stderr.write(`[docker] ERROR: ${message}\n`);
  if (details) {
    process.stderr.write(`${details}\n`);
  }
}

function runDocker(args, options = {}) {
  return spawnSync('docker', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
    ...options,
  });
}

function killPidTree(pid) {
  const numericPid = Number(pid);
  if (!Number.isInteger(numericPid) || numericPid <= 0) return;

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(numericPid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return;
  }

  try {
    process.kill(numericPid, 'SIGTERM');
  } catch {
    // Ignore if already exited
  }
}

function isProcessAlive(pid) {
  const numericPid = Number(pid);
  if (!Number.isInteger(numericPid) || numericPid <= 0) return false;
  try {
    process.kill(numericPid, 0);
    return true;
  } catch (err) {
    return err && err.code === 'EPERM';
  }
}

function stopContainers(quiet = false) {
  if (!quiet) {
    log('Stopping PostgreSQL & Redis containers...');
  }
  const res = runDocker(['compose', '-f', COMPOSE_FILE, 'stop', '-t', '5'], {
    stdio: quiet ? 'ignore' : 'inherit',
  });
  if (!quiet) {
    if (res.status !== 0) {
      fail('Failed to stop Docker containers cleanly.');
    } else {
      log('Containers stopped.');
    }
  }
}

function removeFileSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.rmSync(filePath, { force: true });
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Intermediate spawner exits immediately so the reaper is reparented and survives
 * parent process-tree kills (e.g. Windows taskkill /T).
 */
function detachReaper(doneFile, wrapperPid, childPid) {
  const reaper = spawn(
    process.execPath,
    [__filename, '--reap', doneFile, String(wrapperPid), String(childPid)],
    {
      cwd: REPO_ROOT,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: process.env,
    }
  );
  reaper.unref();
}

/**
 * Detached watchdog: if wrapper dies without writing doneFile (e.g. TerminateProcess),
 * kills the backend child tree and stops Docker containers.
 */
function runReaperMode(doneFile, wrapperPid, childPid) {
  const timer = setInterval(() => {
    if (fs.existsSync(doneFile)) {
      clearInterval(timer);
      removeFileSafe(doneFile);
      process.exit(0);
    }

    if (!isProcessAlive(wrapperPid)) {
      clearInterval(timer);
      killPidTree(childPid);
      stopContainers(true);
      removeFileSafe(doneFile);
      process.exit(0);
    }
  }, 300);
}

function ensureDockerDaemon() {
  const check = runDocker(['info'], { stdio: 'pipe' });
  if (check.status !== 0) {
    fail(
      'Docker daemon is not running or inaccessible. Please start Docker Desktop and retry.',
      (check.stderr || check.stdout || '').trim()
    );
    process.exit(check.status || 1);
  }
}

function startContainers() {
  if (!fs.existsSync(COMPOSE_FILE)) {
    fail(`Missing docker-compose file at ${COMPOSE_FILE}`);
    process.exit(1);
  }

  ensureDockerDaemon();
  log('Starting PostgreSQL & Redis containers...');
  const res = runDocker(['compose', '-f', COMPOSE_FILE, 'up', '-d', '--wait'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    fail('Failed to start Docker containers.');
    process.exit(res.status || 1);
  }
  log('Containers are healthy and ready.');
}

function resolveCommand(cmd, args) {
  if (cmd === 'nest') {
    const nestBin = require.resolve('@nestjs/cli/bin/nest.js', {
      paths: [process.cwd(), REPO_ROOT],
    });
    return { bin: process.execPath, args: [nestBin, ...args], useShell: false };
  }
  if (cmd === 'node') {
    return { bin: process.execPath, args, useShell: false };
  }
  return { bin: cmd, args, useShell: process.platform === 'win32' };
}

function spawnDetachedWatchdog(wrapperPid, childPid) {
  const doneFile = path.join(
    os.tmpdir(),
    `tavolo-docker-done-${wrapperPid}-${Date.now()}.flag`
  );
  const launcher = spawn(
    process.execPath,
    [__filename, '--detach-reaper', doneFile, String(wrapperPid), String(childPid || 0)],
    {
      cwd: REPO_ROOT,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: process.env,
    }
  );
  launcher.unref();
  return doneFile;
}

function main() {
  if (process.argv[2] === '--detach-reaper') {
    detachReaper(process.argv[3], process.argv[4], process.argv[5]);
    return;
  }
  if (process.argv[2] === '--reap') {
    runReaperMode(process.argv[3], process.argv[4], process.argv[5]);
    return;
  }

  const [, , cmd, ...cmdArgs] = process.argv;
  if (!cmd) {
    fail('Usage: node scripts/with-docker.cjs <command> [...args]');
    process.exit(1);
  }

  startContainers();

  const resolved = resolveCommand(cmd, cmdArgs);
  const child = spawn(resolved.bin, resolved.args, {
    cwd: process.cwd(),
    stdio: 'inherit',
    shell: resolved.useShell,
    env: process.env,
  });

  const doneFile = spawnDetachedWatchdog(process.pid, child.pid);

  let containersStopped = false;
  let shuttingDown = false;
  let forceKillTimer = null;

  const stopOnce = () => {
    if (containersStopped) return;
    containersStopped = true;
    stopContainers(false);
    try {
      fs.writeFileSync(doneFile, '1', 'utf8');
    } catch {
      // Ignore
    }
  };

  const finalize = (code) => {
    if (forceKillTimer) {
      clearTimeout(forceKillTimer);
      forceKillTimer = null;
    }
    stopOnce();
    process.exit(code ?? 0);
  };

  child.on('exit', (code, signal) => {
    finalize(code ?? (signal ? 1 : 0));
  });

  child.on('error', (err) => {
    fail(`Failed to launch "${cmd}": ${err.message}`);
    finalize(1);
  });

  const handleSignal = (sig) => {
    if (shuttingDown) return;
    shuttingDown = true;

    if (child.exitCode === null && child.signalCode === null) {
      const waitMs = sig === 'SIGINT' ? 400 : 0;
      forceKillTimer = setTimeout(() => {
        killPidTree(child.pid);
        finalize(0);
      }, waitMs);
    } else {
      finalize(child.exitCode ?? 0);
    }
  };

  process.on('SIGINT', () => handleSignal('SIGINT'));
  process.on('SIGTERM', () => handleSignal('SIGTERM'));
  process.on('SIGHUP', () => handleSignal('SIGHUP'));
  if (process.platform === 'win32') {
    process.on('SIGBREAK', () => handleSignal('SIGBREAK'));
  }

  process.on('exit', () => {
    stopOnce();
  });
}

main();
