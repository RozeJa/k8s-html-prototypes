import { dropRunResources } from './run';

export default async function globalTeardown(): Promise<void> {
  await dropRunResources();
}
