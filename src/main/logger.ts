// Journal applicatif avec rotation (5 Mo). Les secrets ne sont jamais journalisés.
import fs from 'node:fs';
import path from 'node:path';

export class Logger {
  private file: string;
  constructor(readonly dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'calldesk.log');
  }

  private write(level: string, line: string): void {
    try {
      const st = fs.existsSync(this.file) ? fs.statSync(this.file) : null;
      if (st && st.size > 5 * 1024 * 1024) fs.renameSync(this.file, this.file + '.1');
      fs.appendFileSync(this.file, `${new Date().toISOString()} [${level}] ${line}\n`);
    } catch {
      /* journal non critique */
    }
  }

  info(line: string): void {
    this.write('INFO', line);
  }

  debug(line: string): void {
    this.write('SIP', line);
  }
}
