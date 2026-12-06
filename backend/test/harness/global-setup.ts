import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { applyTestEnv } from './env';

export default function globalSetup(): void {
  applyTestEnv();
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: join(__dirname, '..', '..'),
    env: process.env,
    stdio: 'inherit',
  });
}
