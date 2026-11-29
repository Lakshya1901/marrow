"use client";

type BillImage = { mimeType: "image/jpeg" | "image/png"; dataBase64: string };

export async function recognizeBillImages(
  images: BillImage[],
  signal: AbortSignal,
  onProgress: (page: number, total: number, progress: number) => void,
): Promise<{ texts: string[]; unreadPages: number }> {
  const { createWorker, OEM } = await import("tesseract.js");
  signal.throwIfAborted();
  const root = new URL("/ocr-assets/", window.location.origin);
  let currentPage = 1;
  let abort: () => void = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  });
  let reportWorkerError: (error: unknown) => void = () => {};
  const workerError = new Promise<never>((_, reject) => { reportWorkerError = reject; });

  // The worker, WASM and English model are served with Marrow. The image is passed to the local worker.
  const initializing = createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: new URL("worker.min.js", root).href,
    corePath: new URL("tesseract-core-lstm.wasm.js", root).href,
    langPath: root.href,
    workerBlobURL: false,
    errorHandler: reportWorkerError,
    logger: ({ status, progress }) => {
      if (!signal.aborted && status === "recognizing text") {
        onProgress(currentPage, images.length, Math.round(progress * 100));
      }
    },
  });

  try {
    const worker = await Promise.race([initializing, workerError, cancelled]);
    const texts: string[] = [];
    let unreadPages = 0;
    for (const image of images) {
      onProgress(currentPage, images.length, 0);
      const result = await Promise.race([
        worker.recognize(`data:${image.mimeType};base64,${image.dataBase64}`),
        workerError,
        cancelled,
      ]);
      const text = result.data.text.trim();
      if (text) texts.push(text);
      else unreadPages += 1;
      currentPage += 1;
    }
    return { texts, unreadPages };
  } finally {
    signal.removeEventListener("abort", abort);
    void initializing.then((worker) => worker.terminate()).catch(() => {});
  }
}
