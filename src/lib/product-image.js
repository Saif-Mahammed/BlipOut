export async function prepareProductImage(file) {
  if (!file?.type?.startsWith("image/")) throw new Error("Choose a photo of the product label or package.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Choose a product photo smaller than 25 MB.");

  let bitmap;
  if (typeof createImageBitmap === "function") {
    try { bitmap = await createImageBitmap(file); } catch { /* Fall back to the browser image decoder. */ }
  }
  if (!bitmap) {
    const url = URL.createObjectURL(file);
    try {
      bitmap = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight, image, close: () => {} });
        image.onerror = () => reject(new Error("This photo format cannot be read. Choose or capture a JPG, PNG, or WebP photo."));
        image.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare this photo in your browser. Try another image.");
    context.drawImage(bitmap.image || bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.76, 0.66, 0.56]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= 1.8 * 1024 * 1024) return new File([blob], "blipout-product.jpg", { type: "image/jpeg" });
    }
    throw new Error("Could not compress this photo enough. Try a smaller or clearer product photo.");
  } finally {
    bitmap.close?.();
  }
}
