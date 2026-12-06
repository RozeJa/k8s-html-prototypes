/** Promise, který test splní sám, např. aby handler MSW držel odpověď a šel vidět průběh. */
export function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}
