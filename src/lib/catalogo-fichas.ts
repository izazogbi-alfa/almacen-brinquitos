import type { FilaCatalogo } from "@/lib/actualizar-catalogo";

export type FichaCatalogo = {
  filaClave: number;
  clave: string;
  nombre: string;
};

const ETIQUETAS = new Set([
  "clave",
  "existencia",
  "departamento",
  "precio",
  "categoria",
  "catalogo",
]);

function plano(raw: unknown) {
  return String(raw ?? "")
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function etiqueta(raw: unknown) {
  return plano(raw).replace(/:$/, "");
}

export function esEtiquetaClave(raw: unknown) {
  return /^clave\s*:\s*$/.test(plano(raw));
}

/** El Excel de fichas trae muchas celdas "Clave:", no una tabla. */
export function esCatalogoDeFichas(matriz: unknown[][]) {
  let n = 0;
  for (const row of matriz) {
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      if (esEtiquetaClave(cell)) n += 1;
      if (n >= 3) return true;
    }
  }
  return false;
}

function textoUtil(raw: unknown) {
  const t = String(raw ?? "").trim();
  if (!t) return "";
  if (ETIQUETAS.has(etiqueta(t))) return "";
  return t;
}

function skuALaDerecha(row: unknown[], colClave: number) {
  for (let c = colClave + 1; c < row.length; c++) {
    const t = textoUtil(row[c]);
    if (t) return t;
  }
  return "";
}

function nombreArriba(matriz: unknown[][], filaClave: number) {
  const desde = Math.max(0, filaClave - 6);
  for (let r = filaClave - 1; r >= desde; r--) {
    const row = matriz[r] ?? [];
    for (const cell of row) {
      const t = textoUtil(cell);
      if (t) return t;
    }
  }
  return "";
}

/** Lee cada ficha: la clave está a la derecha de "Clave:" y el nombre, arriba. */
export function fichasDeMatriz(matriz: unknown[][]): {
  fichas: FichaCatalogo[];
  duplicadas: number;
} {
  const porClave = new Map<string, FichaCatalogo>();
  let duplicadas = 0;
  matriz.forEach((row, fila) => {
    if (!Array.isArray(row)) return;
    const col = row.findIndex((cell) => esEtiquetaClave(cell));
    if (col < 0) return;
    const clave = skuALaDerecha(row, col);
    const nombre = nombreArriba(matriz, fila);
    if (!clave || !nombre) return;
    const id = clave.toUpperCase();
    if (porClave.has(id)) duplicadas += 1;
    porClave.set(id, { filaClave: fila, clave, nombre });
  });
  return { fichas: [...porClave.values()], duplicadas };
}

/**
 * La foto flotante cae en el bloque de 10 filas de su clave
 * (claves en filas 6, 16, 26… de la hoja, contando desde 0).
 */
export function claveParaFoto(
  filaFoto: number,
  fichas: { filaClave: number; clave: string }[],
): string | null {
  if (fichas.length === 0) return null;
  const idx = Math.floor((filaFoto - 3) / 10);
  if (idx >= 0) {
    const esperada = 6 + 10 * idx;
    const exacta = fichas.find((f) => f.filaClave === esperada);
    if (exacta) return exacta.clave;
  }
  let mejor: { clave: string; dist: number } | null = null;
  for (const f of fichas) {
    const dist = Math.abs(f.filaClave - filaFoto);
    if (dist > 8) continue;
    if (!mejor || dist < mejor.dist) mejor = { clave: f.clave, dist };
  }
  return mejor?.clave ?? null;
}

/** FNV-1a de 64 bits sobre los bytes crudos de la imagen, no sobre el JPEG ya bajado. */
export function hashBytesFoto(bytes: Uint8Array) {
  let h = BigInt("0xcbf29ce484222325");
  const prime = BigInt("0x100000001b3");
  const mask = BigInt("0xffffffffffffffff");
  for (let i = 0; i < bytes.length; i++) {
    h ^= BigInt(bytes[i] ?? 0);
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, "0");
}

export function filasDesdeFichas(
  fichas: FichaCatalogo[],
  hashPorClave: Map<string, string>,
): FilaCatalogo[] {
  return fichas.map((ficha) => {
    const fotoHash = hashPorClave.get(ficha.clave.toUpperCase());
    return {
      clave: ficha.clave,
      nombre: ficha.nombre,
      ...(fotoHash ? { fotoHash } : {}),
    };
  });
}
