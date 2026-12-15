/**
 * Keeps OSSG movable. It fails when the module starts to depend on the host
 * somewhere new, or when a dependency is not written down in ossg/README.md.
 */
import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const readme = read("ossg/README.md");

function filesIn(dir: string): string[] {
  return readdirSync(path.join(root, dir)).flatMap((name) => {
    const file = path.posix.join(dir, name);
    if (name === "node_modules" || name === "generated") return [];
    return statSync(path.join(root, file)).isDirectory()
      ? filesIn(file)
      : /\.(ts|tsx|mjs|js|prisma)$/.test(name)
        ? [file]
        : [];
  });
}

const importsOf = (file: string) =>
  [
    ...read(file).matchAll(/(?:\bfrom\s+|\bimport\(\s*|^import\s+)"([^"]+)"/gm),
  ].map((m) => m[1]);

/** A specifier that reaches into this repository. */
const isLocal = (spec: string) => spec.startsWith("@/") || spec.startsWith(".");

/** Where a local specifier points, from the repository root. */
const target = (file: string, spec: string) =>
  spec.startsWith("@/")
    ? spec.slice(2)
    : path.posix.join(path.posix.dirname(file), spec);

const isTest = (file: string) => file.includes("__tests__");
const moduleFiles = filesIn("ossg").filter((f) => !isTest(f));
const within = (dir: string) => moduleFiles.filter((f) => f.startsWith(dir));

const APP_DIRS = [
  "app/(projects)/(ossg)",
  "app/api/v1/ossg",
  "app/api/v1/partner",
];

describe("OSSG module boundary", () => {
  it("imports the host only from ossg/host", () => {
    const offenders = moduleFiles
      .filter((f) => !f.startsWith("ossg/host/"))
      .flatMap((file) =>
        importsOf(file)
          .filter(isLocal)
          .filter((spec) => !target(file, spec).startsWith("ossg/"))
          .map((spec) => `${file} -> ${spec}`)
      );
    expect(offenders).toEqual([]);
  });

  it("keeps domain rules free of everything but zod", () => {
    const offenders = within("ossg/domain/").flatMap((file) =>
      importsOf(file)
        .filter((spec) =>
          isLocal(spec)
            ? !target(file, spec).startsWith("ossg/domain/")
            : spec !== "zod"
        )
        .map((spec) => `${file} -> ${spec}`)
    );
    expect(offenders).toEqual([]);
  });

  it("keeps browser and server code apart", () => {
    const crossing = (from: string, to: RegExp) =>
      within(from).flatMap((file) =>
        importsOf(file)
          .filter((spec) => isLocal(spec) && to.test(target(file, spec)))
          .map((spec) => `${file} -> ${spec}`)
      );
    expect(
      crossing(
        "ossg/web/",
        /^ossg\/(server\/|host\/(db|http|mail|boundaries)$)/
      )
    ).toEqual([]);
    expect(crossing("ossg/server/", /^ossg\/(web|host\/web)\//)).toEqual([]);
  });

  it("leaves only one-line wiring under app/", () => {
    const offenders = APP_DIRS.flatMap(filesIn).filter(
      (file) =>
        !/^export \{[^}]+\} from "@\/ossg\/[^"]+";$/.test(read(file).trim())
    );
    expect(offenders).toEqual([]);
  });

  it("touches only its own tables outside ossg/host", () => {
    const offenders = moduleFiles
      .filter((f) => !f.startsWith("ossg/host/"))
      .flatMap((file) =>
        [...read(file).matchAll(/\b(?:prisma|tx)\s*\.\s*([a-zA-Z]\w*)/g)]
          .map((m) => m[1])
          .filter((model) => !model.startsWith("ossg"))
          .map((model) => `${file} -> ${model}`)
      );
    expect(offenders).toEqual([]);
  });

  it("lists every host import in the README", () => {
    const missing = within("ossg/host/")
      .flatMap(importsOf)
      .filter(isLocal)
      .filter((spec) => !spec.startsWith("@/ossg/"))
      .filter((spec) => !readme.includes(`\`${spec}\``));
    expect(missing).toEqual([]);
  });

  it("lists every host file that knows about OSSG in the README", () => {
    // Surfboard's own "OSSG" ministry (surfboard/utils/ossg.ts) is unrelated, so match this module's names only.
    const marker =
      /@\/ossg\/|Platform\.OSSG\b|OssgSessionRole|\bmodel Ossg|["'`]\/ossg\b/;
    const missing = [
      "app",
      "components",
      "hooks",
      "lib",
      "utils",
      "prisma/schema",
    ]
      .flatMap(filesIn)
      .filter((f) => !APP_DIRS.some((dir) => f.startsWith(dir)))
      .filter((f) => f !== "prisma/schema/ossg.prisma" && !isTest(f))
      .filter((f) => marker.test(read(f)))
      .filter((f) => !readme.includes(`\`${f}\``));
    expect(missing).toEqual([]);
  });

  it("lists every page in docs/access.md", () => {
    const access = read("ossg/docs/access.md");
    const missing = filesIn("app/(projects)/(ossg)")
      .filter((file) => file.endsWith("/page.tsx"))
      .map((file) =>
        file
          .replace("app/(projects)/(ossg)", "")
          .replace(/\/\([^)]+\)/g, "")
          .replace("/page.tsx", "")
      )
      .filter((url) => !access.includes(` ${url} `));
    expect(missing).toEqual([]);
  });

  it("shares no database relation with the host", () => {
    const schemas = filesIn("prisma/schema");
    const own = read("prisma/schema/ossg.prisma");
    const models = [...own.matchAll(/^(?:model|enum) (\w+)/gm)].map(
      (m) => m[1]
    );
    expect(models.filter((name) => !name.startsWith("Ossg"))).toEqual([]);
    for (const file of schemas.filter((f) => !f.endsWith("ossg.prisma"))) {
      expect(read(file), file).not.toMatch(/\bOssg\w+/);
    }
  });
});
