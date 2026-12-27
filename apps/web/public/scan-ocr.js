// One dedicated worker per scan. Terminating it cancels both startup and OCR.
importScripts("/ocr/tesseract-core-simd-lstm.js");

async function englishModel() {
  const response = await fetch("/ocr/eng.traineddata.gz", { mode: "same-origin" });
  if (!response.ok) throw new Error("English model unavailable");
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Some static hosts already decompress .gz responses.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

self.onmessage = async ({ data: image }) => {
  try {
    self.postMessage({ progress: 0.1 });
    const [core, model] = await Promise.all([
      TesseractCore({
        locateFile: name => "/ocr/" + name,
        TesseractProgress: percent => self.postMessage({ progress: Math.max(0.3, percent / 100) }),
      }),
      englishModel(),
    ]);
    core.FS.writeFile("/eng.traineddata", model);
    core.FS.writeFile("/input", new Uint8Array(await image.arrayBuffer()));
    const api = new core.TessBaseAPI();
    if (api.Init(null, "eng", 1) !== 0) throw new Error("English OCR unavailable");
    api.SetPageSegMode(11); // Sparse text, including questions surrounded by odds and buttons.
    if (api.SetImageFile(1, 0) !== 0 || api.Recognize(null) !== 0) throw new Error("Recognition failed");
    self.postMessage({ text: api.GetUTF8Text() });
    api.End();
  } catch {
    self.postMessage({ error: true });
  }
};
