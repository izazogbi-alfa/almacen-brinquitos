const LADO = 640;
const TOPE = 120_000;

function mimeDeBytes(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return "image/gif";
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  ) {
    return "image/webp";
  }
  return "";
}

function aBase64(bytes: Uint8Array) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/** Baja la foto del Excel a un JPEG chico, como las del catálogo. */
export async function jpegCatalogoDeBytes(
  bytes: Uint8Array,
): Promise<string | null> {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.length <= 100_000) {
    return `data:image/jpeg;base64,${aBase64(bytes)}`;
  }
  const mime = mimeDeBytes(bytes);
  if (!mime || typeof createImageBitmap !== "function") return null;
  const blob = new Blob([Uint8Array.from(bytes)], { type: mime });
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return null;
  }
  try {
    const escala = Math.min(1, LADO / Math.max(bitmap.width, bitmap.height));
    const ancho = Math.max(1, Math.round(bitmap.width * escala));
    const alto = Math.max(1, Math.round(bitmap.height * escala));
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, ancho, alto);
    let calidad = 0.72;
    let data = canvas.toDataURL("image/jpeg", calidad);
    while (data.length > 110_000 && calidad > 0.4) {
      calidad = Math.round((calidad - 0.08) * 100) / 100;
      data = canvas.toDataURL("image/jpeg", calidad);
    }
    if (!data.startsWith("data:image/jpeg") || data.length > TOPE) return null;
    return data;
  } finally {
    bitmap.close();
  }
}
