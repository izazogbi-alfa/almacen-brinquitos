import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  aplicarFilasCatalogo,
  bytesDeTextoBinario,
  diffCatalogo,
  matrizDesdeLibro,
  parseRelsDibujo,
  parseTablaCatalogo,
  ponerFotoArchivo,
} from "../src/lib/actualizar-catalogo.ts";
import {
  claveParaFoto,
  esCatalogoDeFichas,
  fichasDeMatriz,
  hashBytesFoto,
} from "../src/lib/catalogo-fichas.ts";
import type { Producto } from "../src/lib/types.ts";

const lineas = readFileSync("data/catalogo.csv", "utf8")
  .split(/\r?\n/)
  .slice(0, 25);
const matriz = lineas.map((linea) => linea.split(","));
const { fichas } = fichasDeMatriz(matriz);
assert.equal(fichas[0]?.clave, "330");
assert.equal(fichas[0]?.filaClave, 6);
assert.match(fichas[0]?.nombre ?? "", /CAMISA/);
assert.equal(fichas[1]?.clave, "990201");
assert.equal(fichas[1]?.filaClave, 16);
assert.match(fichas[1]?.nombre ?? "", /CRISTO/);
assert.equal(esCatalogoDeFichas(matriz), false);
const tres = matriz.map((row) => [...row]);
tres.push(["", "OTRA"]);
tres.push([]);
tres.push(["", "Clave:", "", "ABC"]);
assert.equal(esCatalogoDeFichas(tres), true);

const ancla = [
  { filaClave: 6, clave: "330" },
  { filaClave: 16, clave: "990201" },
];
assert.equal(claveParaFoto(4, ancla), "330");
assert.equal(claveParaFoto(14, ancla), "990201");
assert.equal(claveParaFoto(100, ancla), null);

const mismos = hashBytesFoto(Uint8Array.from([1, 2, 3, 4]));
assert.equal(hashBytesFoto(Uint8Array.from([1, 2, 3, 4])), mismos);
assert.notEqual(hashBytesFoto(Uint8Array.from([1, 2, 3, 5])), mismos);
assert.equal(mismos.length, 16);

const producto: Producto = {
  id: "p-330",
  sku: "330",
  nombre: "Camisa",
  categoria: "",
  unidad: "pza",
  existencia: 4,
  minimo: 0,
  ubicacion: "",
  foto: "/productos/catalogo/330.jpg",
  esquemaConteo: "esq-iza",
  colores: ["Azul"],
  codigoProveedor: "BR-77",
};

const primera = diffCatalogo([producto], [
  { clave: "330", nombre: "Camisa", fotoHash: mismos },
]);
assert.equal(primera.fotosCambian.length, 1);
assert.equal(primera.actualizar.length, 1);

const igual = diffCatalogo([{ ...producto, fotoArchivo: mismos }], [
  { clave: "330", nombre: "Camisa", fotoHash: mismos },
]);
assert.equal(igual.fotosCambian.length, 0);
assert.equal(igual.sinCambio.length, 1);

const sinFotoEnFicha = diffCatalogo([{ ...producto, fotoArchivo: mismos }], [
  { clave: "330", nombre: "Camisa" },
]);
assert.equal(sinFotoEnFicha.fotosCambian.length, 0);

const soloNombre = aplicarFilasCatalogo([{ ...producto, fotoArchivo: mismos }], [
  { clave: "330", nombre: "Camisa paloma" },
]);
assert.equal(soloNombre[0]?.foto, "/productos/catalogo/330.jpg");
assert.equal(soloNombre[0]?.fotoArchivo, mismos);
assert.equal(soloNombre[0]?.codigoProveedor, "BR-77");
assert.equal(soloNombre[0]?.existencia, 4);

const puesta = ponerFotoArchivo(
  [producto],
  "330",
  "https://blob.example/330.jpg",
  mismos,
);
assert.equal(puesta.aplicada, true);
assert.equal(puesta.yaEstaba, false);
assert.equal(puesta.productos[0]?.foto, "https://blob.example/330.jpg");
assert.equal(puesta.productos[0]?.fotoArchivo, mismos);
assert.equal(puesta.productos[0]?.codigoProveedor, "BR-77");
assert.equal(puesta.productos[0]?.esquemaConteo, "esq-iza");
assert.equal(puesta.productos[0]?.existencia, 4);
const otra = ponerFotoArchivo(puesta.productos, "330", "https://blob.example/330.jpg", mismos);
assert.equal(otra.yaEstaba, true);
assert.equal(ponerFotoArchivo(puesta.productos, "NO", "https://x", mismos).aplicada, false);

const rels = parseRelsDibujo(
  `<Relationship Target="/xl/media/image2.png" Id="rId2" Type="http://x"/>`,
);
assert.equal(rels.rId2, "/xl/media/image2.png");

const buf = readFileSync("scripts/fixtures/mini-catalogo.bin");
const libro = matrizDesdeLibro(buf, "mini-catalogo.xlsx");
const png = libro.fotosBytes.get(1);
assert.ok(png && png[0] === 0x89 && png[1] === 0x50);
const tabla = parseTablaCatalogo(libro.matriz, libro.fotosFila);
const fila330 = tabla.filas.find((f) => f.clave === "330");
assert.equal(fila330?.nombre, "Camisa");
assert.match(fila330?.foto ?? "", /^data:image\/png;base64,/);
assert.equal(esCatalogoDeFichas(libro.matriz), false);

const binario = bytesDeTextoBinario(String.fromCharCode(0xff, 0xd8, 0xff, 0x00));
assert.equal(binario[0], 0xff);
assert.equal(binario[1], 0xd8);
assert.equal(binario.length, 4);

const rid = readFileSync("scripts/fixtures/ficha-rid.bin");
const libroRid = matrizDesdeLibro(rid, "ficha-rid.xlsx");
const fotoRid = libroRid.fotosBytes.get(1);
assert.ok(fotoRid && fotoRid[0] === 0x89 && fotoRid[1] === 0x50);

console.log("ok catalogo-fichas");
