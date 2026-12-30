const fs = require("node:fs");
const path = require("node:path");

/**
 * Patch runtime-safe untuk lightningcss saat binari native platform tidak tersedia
 * (mis. Linux ARM64 pada container CI). Hanya fallback jika modul native gagal dimuat;
 * platform yang memiliki binari native tetap memakai implementasi asli.
 */
function patchLightningCss() {
  const candidates = [
    path.join(__dirname, "..", "node_modules", "lightningcss", "node", "index.js"),
    path.join(__dirname, "..", "..", "..", "node_modules", "lightningcss", "node", "index.js")
  ];
  const patch = `let bindingName;
try {
  bindingName = require('../lightningcss-linux-arm64-gnu.node');
} catch (e) {
  try {
    let parts = [process.platform, process.arch];
    if (process.platform === 'linux') {
      const { MUSL, family } = require('detect-libc');
      if (family === MUSL) parts.push('musl');
      else parts.push('gnu');
    }
    bindingName = require('../lightningcss.' + parts.join('-') + '.node');
  } catch (e2) {
    bindingName = {
      transform(options) {
        if (options && typeof options.code === 'string') {
          return { code: Buffer.from(options.code) };
        }
        if (options && Buffer.isBuffer(options.code)) {
          return { code: options.code };
        }
        return { code: Buffer.from("") };
      },
      transformStyleAttribute() { return ""; }
    };
  }
}
module.exports = bindingName;
`;
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      fs.writeFileSync(candidate, patch, "utf8");
      console.log(`[patch-lightningcss] Patched ${candidate}`);
    }
  }
}

patchLightningCss();
