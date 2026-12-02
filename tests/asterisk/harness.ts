// Démarre un serveur Asterisk local (PBX SIP réel) pour les tests d'intégration.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dgram from 'node:dgram';

export function asteriskAvailable(): boolean {
  return spawnSync('which', ['asterisk']).status === 0;
}

export interface Pbx {
  runDir: string;
  stop(): Promise<void>;
  log(): string;
}

export async function startAsterisk(): Promise<Pbx> {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calldesk-ast-'));
  const etc = path.join(runDir, 'etc');
  fs.mkdirSync(etc);
  for (const d of ['lib', 'spool', 'run', 'log']) fs.mkdirSync(path.join(runDir, d));
  const src = path.join(__dirname, 'etc');
  for (const f of fs.readdirSync(src)) {
    const txt = fs.readFileSync(path.join(src, f), 'utf8').replace(/__ETC__/g, etc).replace(/__RUN__/g, runDir);
    fs.writeFileSync(path.join(etc, f), txt);
  }
  const out: string[] = [];
  const proc: ChildProcess = spawn('asterisk', ['-f', '-n', '-C', path.join(etc, 'asterisk.conf')], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout!.on('data', (d) => out.push(d.toString()));
  proc.stderr!.on('data', (d) => out.push(d.toString()));
  // Attendre que le port SIP réponde à un OPTIONS.
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await sipPing()) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!(await sipPing())) {
    proc.kill('SIGKILL');
    throw new Error('Asterisk ne démarre pas:\n' + out.join(''));
  }
  return {
    runDir,
    log: () => out.join(''),
    stop: async () => {
      proc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 300));
      proc.kill('SIGKILL');
    },
  };
}

function sipPing(): Promise<boolean> {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    const msg =
      'OPTIONS sip:127.0.0.1:5070 SIP/2.0\r\nVia: SIP/2.0/UDP 127.0.0.1:5999;branch=z9hG4bKping' +
      Math.random().toString(36).slice(2) +
      ';rport\r\nMax-Forwards: 70\r\nFrom: <sip:ping@127.0.0.1>;tag=1\r\nTo: <sip:127.0.0.1>\r\nCall-ID: ping' +
      Math.random() +
      '\r\nCSeq: 1 OPTIONS\r\nContent-Length: 0\r\n\r\n';
    const t = setTimeout(() => {
      s.close();
      resolve(false);
    }, 500);
    s.on('message', () => {
      clearTimeout(t);
      s.close();
      resolve(true);
    });
    s.on('error', () => undefined);
    s.send(msg, 5070, '127.0.0.1');
  });
}
