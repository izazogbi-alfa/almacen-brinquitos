import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { escribirBlobBytes } from "@/server/blob-media";
import { blobDisponible } from "@/server/env-remoto";

const PREFIJO = "almacen-brinquitos/productos/";

export function claveArchivoFoto(clave: string) {
  const safe = clave.trim().replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  if (!safe || safe === "." || safe === "..") return "";
  return safe;
}

/** JPEG público: blob en la página publicada, archivo local si no hay blob. */
export async function guardarJpegCatalogo(
  clave: string,
  jpeg: Buffer,
): Promise<string> {
  const safe = claveArchivoFoto(clave);
  if (!safe) throw new Error("Clave inválida para la foto.");
  if (blobDisponible()) {
    const { ok, url } = await escribirBlobBytes(
      `${PREFIJO}${safe}.jpg`,
      jpeg,
      "image/jpeg",
      "public",
    );
    if (!ok || !url) {
      throw new Error("No se pudo guardar la foto. Las demás no se tocaron.");
    }
    return url;
  }
  if (process.env.VERCEL) {
    throw new Error(
      "En la página publicada las fotos nuevas necesitan el almacén de archivos. Avísame si ves este mensaje.",
    );
  }
  const dir = path.join(process.cwd(), "public", "productos", "catalogo");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${safe}.jpg`), jpeg);
  return `/productos/catalogo/${safe}.jpg`;
}
