import { NextResponse } from "next/server";
import { claveArchivoFoto } from "@/server/foto-catalogo";
import { leerDoc } from "@/server/postgres";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sku: string }> },
) {
  const { sku } = await context.params;
  const safe = claveArchivoFoto(decodeURIComponent(sku));
  if (!safe) return new NextResponse(null, { status: 404 });
  const doc = await leerDoc(`catalogo-foto:${safe}`);
  const jpeg =
    doc && typeof doc === "object" && "jpeg" in doc
      ? (doc as { jpeg?: unknown }).jpeg
      : "";
  if (typeof jpeg !== "string" || !jpeg) {
    return new NextResponse(null, { status: 404 });
  }
  const buf = Buffer.from(jpeg, "base64");
  if (buf.length < 32 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return new NextResponse(null, { status: 404 });
  }
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
