/**
 * C0 controls, DEL and everything outside XML 1.0 Char. Garage rejects a whole DeleteObjects
 * batch naming such a key with MalformedXML, so neither the adapter nor the archive check (K6)
 * may let one in.
 */
// With the `u` flag a surrogate pair is one code point, so the range matches lone surrogates only.
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u001f\u007f\ud800-\udfff￾￿]/u;

export function hasForbiddenKeyChar(text: string): boolean {
  return FORBIDDEN.test(text);
}
