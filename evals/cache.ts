import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * A case's measurement is reused while the case and the prompt files are the same: any change to either
 * one changes this fingerprint and the case is measured again.
 */
export function fingerprint(testCase: unknown, promptSources: readonly string[]) {
  const hash = createHash("sha256");
  hash.update(JSON.stringify(testCase));
  for (const source of promptSources) hash.update("\0").update(source);
  return hash.digest("hex");
}

type Entry<T> = { fingerprint: string; observation: T };

/** The cached observation when its fingerprint still matches; nothing otherwise. */
export function readCached<T>(path: string, expected: string): T | null {
  try {
    const entry = JSON.parse(readFileSync(path, "utf8")) as Entry<T>;
    return entry.fingerprint === expected ? entry.observation : null;
  } catch {
    return null;
  }
}

/** Keeps what one case measured. Observations hold the replies only, never a key. */
export function writeCached<T>(path: string, entry: Entry<T>) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(entry, null, 2)}\n`);
}
