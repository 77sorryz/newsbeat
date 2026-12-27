const invalidImage = "Choose a PNG, JPEG or WebP screenshot up to 10 MB.";
const unavailable = "Couldn’t read this screenshot. Try a tighter crop or paste the question.";

async function prepareImage(file: File, signal: AbortSignal): Promise<Blob> {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error(invalidImage);
  // File.type and the picker filter alone don't guarantee a raster image.
  const header = new DataView(await file.slice(0, 12).arrayBuffer());
  if (header.byteLength < 12 || !(
    (file.type === "image/png" && header.getUint32(0) === 0x89504e47 && header.getUint32(4) === 0x0d0a1a0a)
    || (file.type === "image/jpeg" && header.getUint16(0) === 0xffd8 && header.getUint8(2) === 0xff)
    || (file.type === "image/webp" && header.getUint32(0) === 0x52494646 && header.getUint32(8) === 0x57454250)
  )) throw new Error(invalidImage);
  signal.throwIfAborted();

  const image = new Image();
  const url = URL.createObjectURL(file);
  const stop = () => { image.src = ""; };
  signal.addEventListener("abort", stop, { once: true });
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(signal.reason ?? new Error(invalidImage));
      image.src = url;
    });
    signal.throwIfAborted();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) throw new Error(invalidImage);
    if (width * height > 16_000_000) throw new Error("Crop your screenshot to 16 megapixels or less.");
    await image.decode().catch(() => { throw signal.reason ?? new Error(invalidImage); });
    signal.throwIfAborted();

    // Enlarge small screen text, bound working memory and remove image metadata.
    const scale = Math.min(2, 4096 / Math.max(width, height), Math.sqrt(4_000_000 / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(width * scale));
    canvas.height = Math.max(1, Math.floor(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error(unavailable);
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(unavailable)), "image/png");
    });
  } finally {
    signal.removeEventListener("abort", stop);
    URL.revokeObjectURL(url);
  }
}

export async function readScreenshot(file: File, signal: AbortSignal, progress: (fraction: number) => void): Promise<string> {
  signal.throwIfAborted();
  const image = await prepareImage(file, signal);
  signal.throwIfAborted();
  const worker = new Worker("/scan-ocr.js");
  let timeout: number | undefined;
  let abort: (() => void) | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      const fail = () => reject(new Error(unavailable));
      timeout = window.setTimeout(fail, 60_000);
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (typeof data.progress === "number") progress(data.progress);
        else if (typeof data.text === "string") resolve(data.text.trim());
        else fail();
      };
      progress(0.05);
      worker.postMessage(image);
    });
  } finally {
    window.clearTimeout(timeout);
    if (abort) signal.removeEventListener("abort", abort);
    worker.terminate();
  }
}
