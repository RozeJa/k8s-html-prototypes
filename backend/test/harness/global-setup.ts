import { applyTestEnv } from './env';
import { createRunResources } from './run';

export default async function globalSetup(): Promise<void> {
  applyTestEnv();
  await createRunResources();
}
