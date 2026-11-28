import { readFile } from "node:fs/promises";

function readLockedDevDependency(lockText, name) {
  const doc = lockText.split(/\r?\n---\r?\n/).find((part) => part.includes("\nimporters:\n") && part.includes("\n    devDependencies:\n"));
  if (!doc) return undefined;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = doc.match(
    new RegExp(
      `^ {6}(?:'${escaped}'|"${escaped}"|${escaped}):\\r?\\n {8}specifier: (.+)\\r?\\n {8}version: (.+)$`,
      "m",
    ),
  );
  if (!match) return undefined;
  const unquote = (raw) => raw.trim().replace(/^['"]|['"]$/g, "");
  return { specifier: unquote(match[1]), version: unquote(match[2]) };
}

const [packageJsonRaw, pnpmLockRaw] = await Promise.all([
  readFile(new URL("../package.json", import.meta.url), "utf8"),
  readFile(new URL("../pnpm-lock.yaml", import.meta.url), "utf8"),
]);
const packageJson = JSON.parse(packageJsonRaw);

// The communication package stays a peer so a consumer keeps one copy of it. Publishing this package
// before that version is on the registry would ship a dependency nobody can install.
for (const name of ["rmcommunication-ts"]) {
  const peer = packageJson.peerDependencies?.[name];
  const development = packageJson.devDependencies?.[name];
  const locked = readLockedDevDependency(pnpmLockRaw, name);

  if (typeof peer !== "string") throw new Error(`${name} must remain a peer dependency`);
  if (
    development !== peer
    || locked?.specifier !== peer
    || locked.version.startsWith("link:")
    || locked.version.startsWith("file:")
  )
    throw new Error(
      `Publish ${name} first, then set devDependencies.${name} to ${JSON.stringify(peer)} and refresh pnpm-lock.yaml`,
    );
}
