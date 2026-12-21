import { copyFileSync, cpSync } from "node:fs";

// Vercel serves these files directly, without invoking Express.
cpSync("public", "dist", { recursive: true });
copyFileSync("node_modules/lucide/dist/umd/lucide.min.js", "dist/icons.js");
copyFileSync("node_modules/jsqr/dist/jsQR.js", "dist/scan.js");
for (const name of ["lucide", "jsqr"]) {
  copyFileSync(`node_modules/${name}/LICENSE`, `dist/${name}-LICENSE.txt`);
}
