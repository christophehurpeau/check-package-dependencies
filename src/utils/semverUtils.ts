import semver from "semver";

const firstComparatorOperatorRegExp = /(\|\||-)|((?:~?[<>]?|\^?)=?)\s*v?\d/;

/**
 * The operator of the first comparator of a range as written (`^`, `~`, `>=`...), or ""
 * when it has none. `semver` normalizes ranges (`^1.2.3` to `>=1.2.3 <2.0.0-0`), losing
 * it. A comparator needs a numeric major: `~x` has no operator. A `-` or `||` met before
 * any comparator is returned as the operator (`x - 1` gives `-`).
 */
export function getFirstComparatorOperator(range: string): string {
  const match = firstComparatorOperatorRegExp.exec(range);
  return match?.[2] || match?.[1] || "";
}

export interface NpmAlias {
  aliasedName: string;
  range: string;
}

/**
 * Parses an alias to another package, `npm:name@range`, returning null for any
 * other value. The range is optional, `npm:name` aliasing its latest version.
 */
export function parseNpmAlias(version: string): NpmAlias | null {
  if (!version.startsWith("npm:")) return null;
  const target = version.slice("npm:".length);
  const rangeSeparatorIndex = target.indexOf(
    "@",
    target.startsWith("@") ? 1 : 0,
  );
  if (rangeSeparatorIndex === -1) return { aliasedName: target, range: "*" };
  return {
    aliasedName: target.slice(0, rangeSeparatorIndex),
    range: target.slice(rangeSeparatorIndex + 1) || "*",
  };
}

export function getRealVersion(version: string): string {
  const npmAlias = parseNpmAlias(version);
  if (npmAlias) return npmAlias.range;

  if (version.startsWith("workspace:")) {
    const realVersion = version.slice("workspace:".length);
    // "workspace:~" and "workspace:^" are shorthands resolved to the
    // package's own version at publish time; there is no version to check here.
    if (realVersion === "~" || realVersion === "^") return "*";
    return realVersion;
  }

  return version;
}

/**
 * Whether a dependency specifier is a semver range. Anything else — `link:`, `portal:`,
 * `file:`, a git or url specifier, a dist-tag — cannot be ordered or intersected, and the
 * `semver` functions that parse a range (`minVersion`, `intersects`) throw on it.
 */
export function isSemverRange(spec: string): boolean {
  return semver.validRange(spec) !== null;
}

/** A dist-tag such as `next` or `latest`: an identifier with no protocol, path or version. */
export function isDistTag(spec: string): boolean {
  return /^[a-z][\w.-]*$/i.test(spec) && !isSemverRange(spec);
}

/** `semver.minVersion` for a specifier that may not be a range: null instead of a throw. */
export function minVersionOrNull(spec: string): semver.SemVer | null {
  return isSemverRange(spec) ? semver.minVersion(spec) : null;
}

/**
 * `semver.intersects` for specifiers that may not be ranges. A specifier that is not a
 * semver range can only be compared by equality, so two of them intersect when they are
 * the same string, and one of them against a range never does.
 */
export function specsIntersect(
  spec: string,
  otherSpec: string,
  options?: semver.RangeOptions,
): boolean {
  if (spec === otherSpec) return true;
  if (!isSemverRange(spec) || !isSemverRange(otherSpec)) return false;
  return semver.intersects(spec, otherSpec, options);
}
