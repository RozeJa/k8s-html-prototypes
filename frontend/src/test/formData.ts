import { vi } from 'vitest';

/**
 * Zachytí FormData, kterou aplikace předá `fetch` nebo `XMLHttpRequest.send`.
 * Handler MSW tělo multipart se souborem v jsdom přečíst neumí (fetch zatuhne, XHR skončí chybou
 * parseru), proto se odeslaná data ověřují tady. Spy obnoví `restoreMocks` po každém testu.
 */
export function captureFormData() {
  const sent: FormData[] = [];
  const record = (body: unknown) => {
    if (body instanceof FormData) sent.push(body);
  };

  const send = XMLHttpRequest.prototype.send;
  vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(function (
    this: XMLHttpRequest,
    body,
  ) {
    record(body);
    return send.call(this, body);
  });
  const fetch = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    record(init?.body);
    return fetch(input, init);
  });

  return {
    /** Všechny odeslané FormData v pořadí odeslání. */
    sent,
    /** Poslední odeslaná FormData, `undefined`, dokud žádná neodešla. */
    last: () => sent.at(-1),
  };
}
