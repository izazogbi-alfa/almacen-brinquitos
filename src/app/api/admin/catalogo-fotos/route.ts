import { NextResponse } from "next/server";
import { ponerFotoArchivo } from "@/lib/actualizar-catalogo";
import { exigirAdmin, exigirCsrf } from "@/server/auth";
import { guardarJpegCatalogo } from "@/server/foto-catalogo";
import { contrasenaCoincide, withStore } from "@/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_LOTE = 8;
const JPEG_MAX = 200_000;

type FotoEntrada = { clave: string; foto: string; fotoHash: string };

function jpegDeDataUrl(raw: string): Buffer | null {
  const match =
    /^data:image\/jpeg(?:;charset=[^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(
      raw.trim(),
    );
  if (!match?.[1]) return null;
  if (raw.length > JPEG_MAX * 2) return null;
  const buf = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  if (buf.length < 32 || buf.length > JPEG_MAX) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  return buf;
}

function fotosValidas(raw: unknown): FotoEntrada[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LOTE) {
    return null;
  }
  const out: FotoEntrada[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const o = item as { clave?: unknown; foto?: unknown; fotoHash?: unknown };
    const clave = typeof o.clave === "string" ? o.clave.trim() : "";
    const foto = typeof o.foto === "string" ? o.foto : "";
    const fotoHash = typeof o.fotoHash === "string" ? o.fotoHash.trim() : "";
    if (!clave || !/^[\da-f]{16}$/.test(fotoHash) || !jpegDeDataUrl(foto)) {
      continue;
    }
    out.push({ clave, foto, fotoHash });
  }
  return out.length > 0 ? out : null;
}

export async function POST(request: Request) {
  const { user, error } = await exigirAdmin();
  if (!user) {
    return (
      error ??
      NextResponse.json(
        { error: "Solo quien administra puede actualizar las fotos." },
        { status: 403 },
      )
    );
  }
  const csrf = exigirCsrf(request);
  if (csrf.error) return csrf.error;

  const body = (await request.json().catch(() => null)) as {
    password?: unknown;
    fotos?: unknown;
  } | null;
  if (!body) {
    return NextResponse.json({ error: "Falta el cuerpo." }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) {
    return NextResponse.json(
      { error: "Escribe tu contraseña." },
      { status: 400 },
    );
  }
  try {
    if (!contrasenaCoincide(user.id, password)) {
      return NextResponse.json(
        { error: "Contraseña incorrecta. Las fotos no se tocaron." },
        { status: 401 },
      );
    }
  } catch {
    return NextResponse.json(
      { error: "No se pudo comprobar la contraseña. Las fotos no se tocaron." },
      { status: 500 },
    );
  }

  const fotos = fotosValidas(body.fotos);
  if (!fotos) {
    return NextResponse.json(
      { error: "Esas fotos no se pudieron leer. Prueba de nuevo el Excel." },
      { status: 400 },
    );
  }

  let guardadas = 0;
  let omitidas = 0;
  const pendientes: { clave: string; fotoHash: string; jpeg: Buffer }[] = [];
  await withStore((store) => {
    for (const item of fotos) {
      const jpeg = jpegDeDataUrl(item.foto);
      const prev = store.productos.find(
        (p) => p.sku.trim().toUpperCase() === item.clave.toUpperCase(),
      );
      if (!jpeg || !prev) {
        omitidas += 1;
        continue;
      }
      if (prev.fotoArchivo === item.fotoHash && prev.foto) {
        guardadas += 1;
        continue;
      }
      pendientes.push({ clave: item.clave, fotoHash: item.fotoHash, jpeg });
    }
  });

  const escritas: { clave: string; fotoHash: string; url: string }[] = [];
  for (const item of pendientes) {
    try {
      const url = await guardarJpegCatalogo(item.clave, item.jpeg, item.fotoHash);
      escritas.push({ clave: item.clave, fotoHash: item.fotoHash, url });
    } catch (err) {
      if (escritas.length > 0) {
        await withStore((store) => {
          for (const lista of escritas) {
            const puesto = ponerFotoArchivo(
              store.productos,
              lista.clave,
              lista.url,
              lista.fotoHash,
            );
            store.productos = puesto.productos;
            if (puesto.aplicada) guardadas += 1;
          }
        });
      }
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo guardar la foto. Las demás no se tocaron.";
      return NextResponse.json(
        { error: msg, guardadas, omitidas },
        { status: 500 },
      );
    }
  }

  if (escritas.length > 0) {
    await withStore((store) => {
      for (const item of escritas) {
        const puesto = ponerFotoArchivo(
          store.productos,
          item.clave,
          item.url,
          item.fotoHash,
        );
        store.productos = puesto.productos;
        if (puesto.aplicada) guardadas += 1;
        else omitidas += 1;
      }
    });
  }

  return NextResponse.json({ ok: true, guardadas, omitidas });
}
