import { Injectable } from '@nestjs/common';

/**
 * A simulated failure (plan, Simulace chyb). `serving`: the prototype on `subdomain` answers 500.
 * `write` and `delete`: storage writes or deletes of `prototypeId` fail.
 */
export type Fault =
  | { kind: 'serving'; subdomain: string }
  | { kind: 'write'; prototypeId: string }
  | { kind: 'delete'; prototypeId: string };

/** Thrown where a registered fault makes an operation fail. */
export class SimulatedFaultError extends Error {
  constructor(readonly fault: Fault) {
    super(`Simulated ${fault.kind} fault`);
    this.name = 'SimulatedFaultError';
  }
}

const keyOf = (fault: Fault): string =>
  fault.kind === 'serving'
    ? `serving:${fault.subdomain.toLowerCase()}`
    : `${fault.kind}:${fault.prototypeId}`;

@Injectable()
export class FaultService {
  private readonly active = new Map<string, number>();

  /**
   * Activates `fault` until the returned function is called. Registrations of the same fault
   * stack, so one request ending does not lift the fault of a concurrent one.
   */
  register(fault: Fault): () => void {
    const key = keyOf(fault);
    this.active.set(key, (this.active.get(key) ?? 0) + 1);
    let registered = true;
    return () => {
      if (!registered) return;
      registered = false;
      const count = this.active.get(key)! - 1;
      if (count) this.active.set(key, count);
      else this.active.delete(key);
    };
  }

  /** Runs `fn` with `fault` active (`null` = none) and lifts it even when `fn` throws. */
  async during<T>(fault: Fault | null, fn: () => Promise<T>): Promise<T> {
    const unregister = fault ? this.register(fault) : () => undefined;
    try {
      return await fn();
    } finally {
      unregister();
    }
  }

  isActive(fault: Fault): boolean {
    return this.active.has(keyOf(fault));
  }

  throwIfActive(fault: Fault): void {
    if (this.isActive(fault)) throw new SimulatedFaultError(fault);
  }
}
