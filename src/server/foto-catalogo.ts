import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { escribirBlobBytes } from "@/server/blob-media";
import { blobDisponible, postgresDisponible } from "@/server/env-remoto";
import { escribirDoc } from "@/server/postgres";

const PREFIJO = "almacen-brinquitos/productos/";

export function claveArchivoFoto(clave: string) {
  const safe = clave.trim().replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  if (!safe || safe === "." || safe === "..") return "";
  return safe;
}

export function rutaFotoCatalogo(clave: string, fotoHash: string) {
  const safe = claveArchivoFoto(clave);
  const marca = fotoHash.replace(/[^a-f0-9]/g, "").slice(0, 8);
  return `/productos/catalogo-foto/${encodeURIComponent(safe)}?v=${marca}`;
}

/** JPEG público: blob, o la base de la página si no hay blob. */
export async function guardarJpegCatalogo(
  clave: string,
  jpeg: Buffer,
  fotoHash: string,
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
    if (ok && url) {
      const marca = fotoHash.replace(/[^a-f0-9]/g, "").slice(0, 8);
      return marca ? `${url}${url.includes("?") ? "&" : "?"}v=${marca}` : url;
    }
  }
  if (postgresDisponible()) {
    const guardado = await escribirDoc(`catalogo-foto:${safe}`, {
      jpeg: jpeg.toString("base64"),
    });
    if (!guardado) {
      throw new Error("No se pudo guardar la foto. Las demás no se tocaron.");
    }
    return rutaFotoCatalogo(clave, fotoHash);
  }
  if (process.env.VERCEL) {
    throw new Error("No se pudo guardar la foto. Las demás no se tocaron.");
  }
  const dir = path.join(process.cwd(), "public", "productos", "catalogo");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${safe}.jpg`), jpeg);
  return `/productos/catalogo/${safe}.jpg`;
}
