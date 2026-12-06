import type { Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { StepName } from '../../src/api/api.types';
import { STEP } from './deploy';
import { messagesTo } from './mailpit';

export const STEP_DELETE = 'Smazat prototyp a uvolnit subdoménu' satisfies StepName;

type StepRow = [StepName, 'OK' | 'CHYBA'];

/** Paths of the BPMN model through a deletion. SVC-04 failure is a branch the portal adds, no SVC-06 or SVC-07. */
export const DELETE_FLOW = {
  success: [
    [STEP_DELETE, 'OK'],
    [STEP.history, 'OK'],
    [STEP.slack, 'OK'],
  ],
  failed: [[STEP_DELETE, 'CHYBA']],
} satisfies Record<string, StepRow[]>;

/**
 * `DELETE /api/prototypes/:id` as the detail page sends it: `body` as JSON, `undefined` = no body
 * at all (Q-F04-2).
 */
export function deletePrototype(agent: TestAgent, id: string, body?: object): Test {
  const req = agent.delete(`/api/prototypes/${id}`).set('X-Portal-Request', '1');
  return body === undefined ? req : req.send(body);
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function expectNoEmail(to: string): Promise<void> {
  // A deploy waits for SMTP, Mailpit stores a message a moment later.
  await sleep(300);
  expect(await messagesTo(to)).toEqual([]);
}

/** A sentence for the user, not a technical message (AK-24). */
export function expectCzechSentence(text: string | null | undefined): void {
  expect(text?.trim()).toBeTruthy();
  expect(text).toMatch(/[áčďéěíňóřšťúůýž]/i);
  expect(text).not.toMatch(/Simulated|fault|Error\b|ECONN|undefined|\bnull\b|\bfailed\b/);
}
