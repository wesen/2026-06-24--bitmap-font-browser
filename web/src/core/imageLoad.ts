// Browser-only helper: fetch a PNG sheet and decode it to ImageData via an
// offscreen canvas. Kept out of the portable core (it touches the DOM); the
// rest of core/ operates on the resulting ImageData structurally.

export async function loadImageData(url: string): Promise<ImageData> {
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`failed to load image: ${url}`));
    img.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2d context unavailable");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
