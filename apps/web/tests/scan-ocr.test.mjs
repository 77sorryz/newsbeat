import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(readFileSync(new URL("../lib/scan-ocr.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const png = new File([readFileSync(new URL("../public/brand/newsbeat-16.png", import.meta.url))], "private.png", { type: "image/png" });

function browser({ width = 3000, height = 3000, corrupt = false, onScan } = {}) {
  const state = { workers: 0, terminated: 0, revoked: 0 };
  class Image {
    naturalWidth = width;
    naturalHeight = height;
    set src(url) { this.onload(); }
    async decode() { if (corrupt) throw new Error("bad pixels"); }
  }
  const canvas = {
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toBlob: callback => callback(new Blob(["pixels"], { type: "image/png" })),
  };
  class Worker {
    constructor(url) { assert.equal(url, "/scan-ocr.js"); state.workers++; }
    postMessage(image) {
      assert.equal(image.type, "image/png");
      assert.equal(image.name, undefined);
      onScan(data => this.onmessage({ data }));
    }
    terminate() { state.terminated++; }
  }
  const url = { createObjectURL: () => "blob:local", revokeObjectURL: () => state.revoked++ };
  const exports = {};
  new Function("exports", "Worker", "Image", "URL", "document", "window", outputText)(
    exports, Worker, Image, url, { createElement: () => canvas }, globalThis);
  return { ...exports, state, canvas };
}

test("oversize, spoofed, undecodable and over-resolution images never start OCR", async () => {
  for (const [file, options, expected] of [
    [{ size: 10 * 1024 * 1024 + 1 }, {}, /10 MB/],
    [new File(["<svg></svg> "], "spoof.png", { type: "image/png" }), {}, /PNG/],
    [png, { corrupt: true }, /PNG/],
    [png, { width: 6000 }, /16 megapixels/],
  ]) {
    const { readScreenshot, state } = browser(options);
    await assert.rejects(readScreenshot(file, new AbortController().signal, () => {}), expected);
    assert.equal(state.workers, 0);
    assert.equal(state.revoked, file === png ? 1 : 0);
  }
});

test("bounded image scans release the object URL, worker and abort handler on every outcome", async () => {
  for (const outcome of ["success", "failure", "abort"]) {
    const controller = new AbortController();
    const { readScreenshot, state, canvas } = browser({ onScan(send) {
      send({ progress: 0.3 });
      if (outcome === "abort") controller.abort();
      else send(outcome === "success" ? { text: " Will Bitcoin reach $100,000?\n" } : { error: true });
    } });
    const progress = [];
    const result = readScreenshot(png, controller.signal, n => progress.push(n));
    if (outcome === "success") assert.equal(await result, "Will Bitcoin reach $100,000?");
    else await assert.rejects(result, outcome === "failure" ? /paste the question/ : { name: "AbortError" });
    assert.deepEqual(progress, [0.05, 0.3]);
    assert.equal(canvas.width * canvas.height, 4_000_000);
    assert.deepEqual(state, { workers: 1, terminated: 1, revoked: 1 });
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
  }
});
