import { copyFile, mkdir } from "node:fs/promises";

const output = new URL("../public/ocr-assets/", import.meta.url);
await mkdir(output, { recursive: true });

const files = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "tesseract-core-lstm.wasm.js": "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "eng.traineddata.gz": "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
};

await Promise.all(Object.entries(files).map(([name, source]) =>
  copyFile(new URL(`../node_modules/${source}`, import.meta.url), new URL(name, output)),
));
