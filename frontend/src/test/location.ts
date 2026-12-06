import { vi } from 'vitest';

/** jsdom navigaci neumí a `location.assign` nejde špehovat, proto se celé `location` nahradí. */
export function mockLocationAssign() {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  return assign;
}
