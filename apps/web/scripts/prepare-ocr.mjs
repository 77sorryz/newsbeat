import { copyFileSync, mkdirSync } from "node:fs";
import { basename } from "node:path";

// Keep the OCR runtime out of the app bundle and source control. Resolve against
// the web workspace so this also works when npm hoists packages to the root.
const output = new URL("../public/ocr/", import.meta.url);
mkdirSync(output, { recursive: true });
for (const asset of [
  "tesseract.js-core/tesseract-core-simd-lstm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm",
  "tesseract.js-core/LICENSE",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  copyFileSync(new URL(import.meta.resolve(asset)), new URL(basename(asset), output));
}
