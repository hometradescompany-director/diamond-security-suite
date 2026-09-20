export type SbomFormat = "cyclonedx" | "spdx";

export interface NormalizedComponent {
  ecosystem: string;
  name: string;
  version: string;
  purl: string | null;
  licenses: string[];
}

export interface ParsedSbom {
  format: SbomFormat;
  components: NormalizedComponent[];
  warnings: string[];
}

export interface SbomDrift {
  added: NormalizedComponent[];
  removed: NormalizedComponent[];
  changed: Array<{
    ecosystem: string;
    name: string;
    before: string;
    after: string;
  }>;
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function inferEcosystem(purl: string | null): string {
  if (!purl?.startsWith("pkg:")) return "unknown";
  const type = purl.slice(4).split("/")[0]?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    npm: "npm",
    pypi: "pypi",
    cargo: "cargo",
    golang: "go",
    maven: "maven",
    nuget: "nuget",
    gem: "rubygems",
  };
  return map[type] ?? type || "unknown";
}

function uniqueComponents(components: NormalizedComponent[]): NormalizedComponent[] {
  const map = new Map<string, NormalizedComponent>();
  for (const component of components) {
    const key = `${component.ecosystem}:${component.name}@${component.version}`;
    const previous = map.get(key);
    if (!previous) {
      map.set(key, component);
      continue;
    }
    map.set(key, {
      ...previous,
      purl: previous.purl ?? component.purl,
      licenses: Array.from(new Set([...previous.licenses, ...component.licenses])).sort(),
    });
  }
  return Array.from(map.values()).sort((a, b) =>
    `${a.ecosystem}:${a.name}@${a.version}`.localeCompare(
      `${b.ecosystem}:${b.name}@${b.version}`,
    ),
  );
}

function cycloneLicenses(component: UnknownRecord): string[] {
  const raw = Array.isArray(component.licenses) ? component.licenses : [];
  const values: string[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const license = asRecord(record.license);
    const expression = typeof record.expression === "string" ? record.expression : null;
    const id = license && typeof license.id === "string" ? license.id : null;
    const name = license && typeof license.name === "string" ? license.name : null;
    const value = expression ?? id ?? name;
    if (value) values.push(value);
  }
  return Array.from(new Set(values)).sort();
}

function parseCycloneDx(root: UnknownRecord): ParsedSbom {
  const warnings: string[] = [];
  const rawComponents = Array.isArray(root.components) ? root.components : [];
  const components: NormalizedComponent[] = [];

  for (const raw of rawComponents) {
    const component = asRecord(raw);
    if (!component) continue;
    const name = typeof component.name === "string" ? component.name.trim() : "";
    const version = typeof component.version === "string" ? component.version.trim() : "";
    const purl = typeof component.purl === "string" ? component.purl : null;
    if (!name || !version) {
      warnings.push("Skipped a CycloneDX component without both name and version.");
      continue;
    }
    components.push({
      ecosystem: inferEcosystem(purl),
      name,
      version,
      purl,
      licenses: cycloneLicenses(component),
    });
  }

  return { format: "cyclonedx", components: uniqueComponents(components), warnings };
}

function spdxPurl(pkg: UnknownRecord): string | null {
  const refs = Array.isArray(pkg.externalRefs) ? pkg.externalRefs : [];
  for (const raw of refs) {
    const ref = asRecord(raw);
    if (!ref) continue;
    const type = typeof ref.referenceType === "string" ? ref.referenceType.toLowerCase() : "";
    const locator = typeof ref.referenceLocator === "string" ? ref.referenceLocator : "";
    if (type.includes("purl") || locator.startsWith("pkg:")) return locator || null;
  }
  return null;
}

function parseSpdx(root: UnknownRecord): ParsedSbom {
  const warnings: string[] = [];
  const rawPackages = Array.isArray(root.packages) ? root.packages : [];
  const components: NormalizedComponent[] = [];

  for (const raw of rawPackages) {
    const pkg = asRecord(raw);
    if (!pkg) continue;
    const name = typeof pkg.name === "string" ? pkg.name.trim() : "";
    const version = typeof pkg.versionInfo === "string" ? pkg.versionInfo.trim() : "";
    const purl = spdxPurl(pkg);
    if (!name || !version) {
      warnings.push("Skipped an SPDX package without both name and versionInfo.");
      continue;
    }
    const license =
      typeof pkg.licenseConcluded === "string" && pkg.licenseConcluded !== "NOASSERTION"
        ? [pkg.licenseConcluded]
        : typeof pkg.licenseDeclared === "string" && pkg.licenseDeclared !== "NOASSERTION"
          ? [pkg.licenseDeclared]
          : [];
    components.push({
      ecosystem: inferEcosystem(purl),
      name,
      version,
      purl,
      licenses: license,
    });
  }

  return { format: "spdx", components: uniqueComponents(components), warnings };
}

export function parseSbom(
  content: string,
  requestedFormat: "auto" | SbomFormat = "auto",
): ParsedSbom {
  const root = asRecord(JSON.parse(content));
  if (!root) throw new Error("SBOM root must be a JSON object.");

  const detected: SbomFormat | null =
    requestedFormat !== "auto"
      ? requestedFormat
      : root.bomFormat === "CycloneDX"
        ? "cyclonedx"
        : typeof root.spdxVersion === "string"
          ? "spdx"
          : null;

  if (!detected) {
    throw new Error("Could not identify SBOM format. Expected CycloneDX or SPDX JSON.");
  }

  return detected === "cyclonedx" ? parseCycloneDx(root) : parseSpdx(root);
}

function componentIdentity(component: NormalizedComponent): string {
  return `${component.ecosystem}:${component.name}`;
}

export function compareSboms(baseline: ParsedSbom, current: ParsedSbom): SbomDrift {
  const before = new Map(baseline.components.map((component) => [componentIdentity(component), component]));
  const after = new Map(current.components.map((component) => [componentIdentity(component), component]));

  const added: NormalizedComponent[] = [];
  const removed: NormalizedComponent[] = [];
  const changed: SbomDrift["changed"] = [];

  for (const [key, component] of after) {
    const prior = before.get(key);
    if (!prior) {
      added.push(component);
    } else if (prior.version !== component.version) {
      changed.push({
        ecosystem: component.ecosystem,
        name: component.name,
        before: prior.version,
        after: component.version,
      });
    }
  }

  for (const [key, component] of before) {
    if (!after.has(key)) removed.push(component);
  }

  return {
    added: added.sort((a, b) => componentIdentity(a).localeCompare(componentIdentity(b))),
    removed: removed.sort((a, b) => componentIdentity(a).localeCompare(componentIdentity(b))),
    changed: changed.sort((a, b) =>
      `${a.ecosystem}:${a.name}`.localeCompare(`${b.ecosystem}:${b.name}`),
    ),
  };
}
