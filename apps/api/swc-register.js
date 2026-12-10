// Dev only: compiles the API's own .ts files with the same .swcrc as `pnpm build`.
// Other .ts files (packages/shared) keep Node's type stripping, as in production.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { transformSync } = require("@swc/core");

const configFile = join(__dirname, ".swcrc");
const srcDir = join(__dirname, "src");
const stripTypes = require.extensions[".ts"];

require.extensions[".ts"] = (module, filename) => {
  if (!filename.startsWith(srcDir)) return stripTypes(module, filename);
  const { code } = transformSync(readFileSync(filename, "utf8"), { filename, configFile });
  module._compile(code, filename);
};
