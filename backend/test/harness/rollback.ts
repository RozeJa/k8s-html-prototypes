import type { Response, Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { StepName } from '../../src/api/api.types';
import { deployResult, STEP, uploadNew, uploadVersion } from './deploy';

export const SET_STEP: StepName = 'Nastavit vybranou verzi jako aktuální';

type StepRow = [StepName, 'OK' | 'CHYBA'];

/** Paths of the BPMN model through a return to a version (UC-03). */
export const ROLLBACK_FLOW = {
  success: [
    [SET_STEP, 'OK'],
    [STEP.test, 'OK'],
    [STEP.history, 'OK'],
    [STEP.slack, 'OK'],
  ],
  unavailable: [
    [SET_STEP, 'OK'],
    [STEP.test, 'CHYBA'],
    [STEP.restore, 'OK'],
    [STEP.email, 'OK'],
  ],
  // SVC-03: a failed pointer change counts as a failed test, SVC-05 is not called.
  writeFailed: [
    [SET_STEP, 'CHYBA'],
    [STEP.restore, 'OK'],
    [STEP.email, 'OK'],
  ],
} satisfies Record<string, StepRow[]>;

/** `POST /api/prototypes/:id/current-version` as the detail page sends it. */
export function setCurrentVersion(agent: TestAgent, prototypeId: string, body: object): Test {
  return agent
    .post(`/api/prototypes/${prototypeId}/current-version`)
    .set('X-Portal-Request', '1')
    .send(body);
}

export interface VersionUpload {
  archive: Buffer;
  description: string;
}

/**
 * Creates the prototype and its versions 1..n through the B07 endpoints, the last one current.
 * Throws with the response when B07 does not deploy, so a broken setup is not read as a B08 failure.
 */
export async function deployVersions(
  agent: TestAgent,
  subdomain: string,
  [first, ...rest]: VersionUpload[],
): Promise<string> {
  const expectDeployed = (res: Response, number: number) => {
    if (res.status !== 200 || deployResult(res).outcome !== 'USPECH')
      throw new Error(
        `Příprava přes B07: nahrání verze ${number} vrátilo HTTP ${res.status} ${JSON.stringify(res.body)}`,
      );
  };
  const created = await uploadNew(agent, subdomain, first);
  expectDeployed(created, 1);
  const id = deployResult(created).prototypeId;
  for (const [i, upload] of rest.entries())
    expectDeployed(await uploadVersion(agent, id, upload), i + 2);
  return id;
}

/** A message for the user: present and not a framework or technical text (409, 404, 400). */
export function expectUserMessage(res: Response, status: number): string {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ message: expect.any(String) as unknown });
  const { message } = res.body as { message: string };
  expect(message.trim()).toBeTruthy();
  expect(message).not.toMatch(
    /Not Found|Conflict|Bad Request|Cannot|Error\b|undefined|\bnull\b|Prisma|Simulated/,
  );
  return message;
}

/** A Czech sentence for the user, not a technical message (AK-24). */
export function expectCzechSentence(text: string | null | undefined): void {
  expect(text?.trim()).toBeTruthy();
  expect(text).toMatch(/[áčďéěíňóřšťúůýž]/i);
  expect(text).not.toMatch(/Simulated|fault|Error\b|ECONN|undefined|\bnull\b|\bfailed\b|Prisma/);
}
