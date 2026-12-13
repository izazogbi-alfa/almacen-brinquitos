"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CabeceraConfiguracion } from "@/components/cabecera-configuracion";
import { DialogQuitarConClave } from "@/components/dialog-quitar-con-clave";
import { AsyncGate, EmptyView } from "@/components/status-views";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useInventory } from "@/lib/inventory-context";
import {
  diffCatalogo,
  matrizDesdeLibro,
  parseTablaCatalogo,
  type DiffCatalogo,
  type FilaCatalogo,
} from "@/lib/actualizar-catalogo";
import {
  claveParaFoto,
  esCatalogoDeFichas,
  fichasDeMatriz,
  filasDesdeFichas,
  hashBytesFoto,
} from "@/lib/catalogo-fichas";
import { jpegCatalogoDeBytes } from "@/lib/foto-catalogo-cliente";
import { HREF_CONFIGURACION } from "@/lib/secciones-configuracion";

const LOTE_FOTOS = 6;

function muestras(filas: FilaCatalogo[], n = 4) {
  return filas.slice(0, n);
}

function ActualizarCatalogo() {
  const { user, productos, retry } = useInventory();
  const [errorArchivo, setErrorArchivo] = useState("");
  const [filas, setFilas] = useState<FilaCatalogo[] | null>(null);
  const [aviso, setAviso] = useState("");
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [modoFichas, setModoFichas] = useState(false);
  const [fotosReconocidas, setFotosReconocidas] = useState(0);
  const [falloFotos, setFalloFotos] = useState(false);
  const [progreso, setProgreso] = useState("");
  const jpegPorClave = useRef(new Map<string, string>());
  const lecturaId = useRef(0);

  const diff: DiffCatalogo | null = useMemo(() => {
    if (!filas) return null;
    return diffCatalogo(productos, filas);
  }, [filas, productos]);

  if (user?.rol !== "admin") {
    return (
      <EmptyView
        titulo="Solo quien administra"
        detalle="Actualizar el catálogo desde Excel es de Iza. No borra existencias ni esquemas."
      />
    );
  }

  async function leerArchivo(file: File | undefined) {
    const lectura = ++lecturaId.current;
    setErrorArchivo("");
    setFilas(null);
    setAviso("");
    setNombreArchivo("");
    setModoFichas(false);
    setFotosReconocidas(0);
    setFalloFotos(false);
    setProgreso("");
    jpegPorClave.current = new Map();
    if (!file) return;
    const bajo = file.name.toLowerCase();
    if (
      !bajo.endsWith(".xlsx") &&
      !bajo.endsWith(".xls") &&
      !bajo.endsWith(".csv")
    ) {
      setErrorArchivo("Sube un Excel (.xlsx) o un CSV.");
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      if (lecturaId.current !== lectura) return;
      const { matriz, fotosFila, fotosBytes } = matrizDesdeLibro(buf, file.name);
      if (esCatalogoDeFichas(matriz)) {
        const { fichas, duplicadas } = fichasDeMatriz(matriz);
        if (fichas.length === 0) {
          setErrorArchivo(
            "Vi fichas con Clave, pero ninguna trae clave y nombre.",
          );
          return;
        }
        const bytesPorClave = new Map<string, Uint8Array>();
        for (const [fila, bytes] of fotosBytes) {
          const clave = claveParaFoto(fila, fichas);
          if (!clave) continue;
          const id = clave.toUpperCase();
          if (!bytesPorClave.has(id)) bytesPorClave.set(id, bytes);
        }
        const hashPorClave = new Map<string, string>();
        for (const [id, bytes] of bytesPorClave) {
          hashPorClave.set(id, hashBytesFoto(bytes));
        }
        const preview = diffCatalogo(
          productos,
          filasDesdeFichas(fichas, hashPorClave),
        );
        const subir = new Set(
          [...preview.fotosCambian, ...preview.nuevos]
            .filter((f) => f.fotoHash)
            .map((f) => f.clave.toUpperCase()),
        );
        const hashOk = new Map<string, string>();
        const jpeg = new Map<string, string>();
        let leidas = 0;
        let noLeidas = 0;
        const total = subir.size;
        for (const [id, bytes] of bytesPorClave) {
          const hash = hashPorClave.get(id);
          if (!hash) continue;
          if (!subir.has(id)) {
            hashOk.set(id, hash);
            continue;
          }
          if (lecturaId.current !== lectura) return;
          leidas += 1;
          if (leidas === 1 || leidas % 8 === 0 || leidas === total) {
            setAviso(`Preparando fotos ${leidas} de ${total}…`);
            await new Promise((r) => setTimeout(r, 0));
          }
          const data = await jpegCatalogoDeBytes(bytes);
          if (!data) {
            noLeidas += 1;
            continue;
          }
          hashOk.set(id, hash);
          jpeg.set(id, data);
        }
        if (lecturaId.current !== lectura) return;
        jpegPorClave.current = jpeg;
        const filasFicha = filasDesdeFichas(fichas, hashOk);
        setFilas(filasFicha);
        setModoFichas(true);
        setFotosReconocidas(bytesPorClave.size);
        setFalloFotos(bytesPorClave.size > 0 && jpeg.size === 0 && noLeidas > 0);
        setNombreArchivo(file.name);
        const extras: string[] = [
          "Leí las fichas. Cada foto queda con su clave.",
        ];
        if (bytesPorClave.size === 0) {
          extras.push(
            "No reconocí imágenes. Si fotos a cambiar queda en 0, no apliques: las fotos actuales se quedan.",
          );
        } else if (jpeg.size > 0) {
          extras.push(`${jpeg.size} fotos listas para comparar.`);
        } else if (subir.size === 0) {
          extras.push("Las fotos de este archivo ya están en la app.");
        }
        if (noLeidas > 0) {
          extras.push(
            `${noLeidas} imagen${noLeidas === 1 ? "" : "es"} no se pudo leer.`,
          );
        }
        if (duplicadas > 0) {
          extras.push(
            `${duplicadas} clave${duplicadas === 1 ? "" : "s"} repetida${duplicadas === 1 ? "" : "s"}: se usa la última.`,
          );
        }
        setAviso(extras.join(" "));
        return;
      }

      const parsed = parseTablaCatalogo(matriz, fotosFila);
      if (parsed.error) {
        setErrorArchivo(parsed.error);
        return;
      }
      setFilas(parsed.filas);
      setNombreArchivo(file.name);
      const extras: string[] = [];
      if (parsed.sinClave) {
        extras.push(
          `${parsed.sinClave} fila${parsed.sinClave === 1 ? "" : "s"} sin Clave o Nombre: se ignoran.`,
        );
      }
      if (parsed.duplicadas) {
        extras.push(
          `${parsed.duplicadas} clave${parsed.duplicadas === 1 ? "" : "s"} repetida${parsed.duplicadas === 1 ? "" : "s"}: se usa la última.`,
        );
      }
      if (!parsed.tieneColumnaFoto && fotosFila.size === 0) {
        extras.push("No hay columna de foto: las fotos actuales se quedan.");
      }
      setAviso(extras.join(" "));
    } catch (err) {
      if (lecturaId.current !== lectura) return;
      setErrorArchivo(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo. Prueba .xlsx o .csv.",
      );
    }
  }

  const hayCambios =
    (diff?.actualizar.length ?? 0) + (diff?.nuevos.length ?? 0) > 0;
  const fotosNuevas = diff?.nuevos.filter((f) => f.fotoHash).length ?? 0;

  async function aplicar(password: string) {
    if (!filas || !diff) return;
    if (modoFichas) {
      const nombres = filas.map((f) => ({ clave: f.clave, nombre: f.nombre }));
      const TAM_NOMBRES = 200;
      for (let i = 0; i < nombres.length; i += TAM_NOMBRES) {
        const lote = nombres.slice(i, i + TAM_NOMBRES);
        setProgreso(
          `Guardando nombres ${Math.min(i + lote.length, nombres.length)} de ${nombres.length}…`,
        );
        const res = await fetch("/api/admin/catalogo-actualizar", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filas: lote, password }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(
            data.error ??
              "No se pudo guardar el catálogo. Prueba otra vez.",
          );
        }
      }
      const pedidas = [...diff.fotosCambian, ...diff.nuevos].filter(
        (f) => f.fotoHash && jpegPorClave.current.has(f.clave.toUpperCase()),
      );
      let hechas = 0;
      for (let i = 0; i < pedidas.length; i += LOTE_FOTOS) {
        const lote = pedidas.slice(i, i + LOTE_FOTOS).map((f) => ({
          clave: f.clave,
          fotoHash: f.fotoHash,
          foto: jpegPorClave.current.get(f.clave.toUpperCase()) ?? "",
        }));
        setProgreso(
          `Guardando fotos ${Math.min(i + lote.length, pedidas.length)} de ${pedidas.length}…`,
        );
        const fotoRes = await fetch("/api/admin/catalogo-fotos", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fotos: lote, password }),
        });
        const fotoData = (await fotoRes.json().catch(() => ({}))) as {
          error?: string;
          guardadas?: number;
          omitidas?: number;
        };
        if (!fotoRes.ok) {
          retry();
          throw new Error(
            `Se guardaron ${hechas} fotos y luego falló. ${fotoData.error ?? "Vuelve a subir el mismo Excel: las que ya quedaron no se repiten."}`,
          );
        }
        hechas += fotoData.guardadas ?? lote.length;
      }
      retry();
      setConfirmar(false);
      setProgreso("");
      jpegPorClave.current = new Map();
      toast.success(
        `Listo. ${diff.actualizar.length} actualizados, ${diff.nuevos.length} nuevos, ${hechas} fotos. Lo demás sigue.`,
      );
      return;
    }

    const res = await fetch("/api/admin/catalogo-actualizar", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filas, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      actualizar?: number;
      nuevos?: number;
      fotosCambian?: number;
    };
    if (!res.ok) {
      throw new Error(data.error ?? "No se pudo actualizar.");
    }
    retry();
    setConfirmar(false);
    toast.success(
      `Listo. ${data.actualizar ?? 0} actualizados, ${data.nuevos ?? 0} nuevos, ${data.fotosCambian ?? 0} fotos. Lo demás sigue.`,
    );
  }

  return (
    <div className="space-y-4">
      <CabeceraConfiguracion
        titulo="Actualizar catálogo"
        descripcion="Sube el Excel de siempre. Lee cada ficha y junta la foto con su clave. Antes de la contraseña ves cuántas fotos cambian. Si ese número es 0, no apliques: las imágenes no se reconocieron. No borra existencias, esquemas, colores, tallas ni el código de proveedor."
        volverHref={HREF_CONFIGURACION}
      />

      <div className="space-y-2">
        <Label htmlFor="archivo-catalogo">Archivo</Label>
        <Input
          id="archivo-catalogo"
          type="file"
          accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="h-12 pt-2 text-sm"
          onChange={(e) => void leerArchivo(e.target.files?.[0])}
        />
        <p className="text-xs text-muted-foreground">
          Sirve el Excel de fichas o una tabla con columnas Clave y Nombre.
          Foto, Fotos o URL es opcional. Una celda de foto vacía no quita la
          que ya está.
        </p>
      </div>

      {errorArchivo ? (
        <EmptyView titulo="Archivo inválido" detalle={errorArchivo} />
      ) : null}

      {aviso && !filas && !errorArchivo ? (
        <p className="text-sm text-muted-foreground">{aviso}</p>
      ) : null}

      {!filas && !errorArchivo ? (
        <EmptyView
          titulo="Aún no hay archivo"
          detalle="En el teléfono o en la computadora: elige el Excel o CSV de artículos."
        />
      ) : null}

      {filas && diff ? (
        <div className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
          <p className="text-sm font-medium">{nombreArchivo}</p>
          {aviso ? (
            <p className="text-sm text-muted-foreground">{aviso}</p>
          ) : null}
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <li className="rounded-xl border px-3 py-3">
              <p className="font-heading text-3xl font-semibold">
                {diff.actualizar.length}
              </p>
              <p className="text-sm text-muted-foreground">a actualizar</p>
            </li>
            <li className="rounded-xl border px-3 py-3">
              <p className="font-heading text-3xl font-semibold">
                {diff.nuevos.length}
              </p>
              <p className="text-sm text-muted-foreground">nuevos</p>
            </li>
            <li className="rounded-xl border px-3 py-3">
              <p className="font-heading text-3xl font-semibold">
                {diff.sinCambio.length}
              </p>
              <p className="text-sm text-muted-foreground">sin cambio</p>
            </li>
            <li className="rounded-xl border px-3 py-3">
              <p className="font-heading text-3xl font-semibold">
                {diff.fotosCambian.length}
              </p>
              <p className="text-sm text-muted-foreground">fotos a cambiar</p>
            </li>
          </ul>
          {modoFichas && (fotosReconocidas === 0 || falloFotos) ? (
            <p className="text-sm text-destructive" role="alert">
              Fotos a cambiar: 0. No pulses Aplicar si lo que querías era subir
              fotos. Las actuales se quedan.
            </p>
          ) : null}
          {modoFichas &&
          fotosReconocidas > 0 &&
          !falloFotos &&
          diff.fotosCambian.length === 0 &&
          fotosNuevas === 0 ? (
            <p className="text-sm text-muted-foreground">
              Las fotos de este archivo ya están. No se vuelven a subir.
            </p>
          ) : null}
          {muestras(diff.actualizar).length > 0 ? (
            <p className="text-sm text-muted-foreground">
              Ej. actualizar:{" "}
              {muestras(diff.actualizar)
                .map((f) => f.clave)
                .join(", ")}
            </p>
          ) : null}
          {muestras(diff.nuevos).length > 0 ? (
            <p className="text-sm text-muted-foreground">
              Ej. nuevos:{" "}
              {muestras(diff.nuevos)
                .map((f) => f.clave)
                .join(", ")}
            </p>
          ) : null}
          {muestras(diff.fotosCambian).length > 0 ? (
            <p className="text-sm text-muted-foreground">
              Ej. fotos:{" "}
              {muestras(diff.fotosCambian)
                .map((f) => f.clave)
                .join(", ")}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Las claves que ya están en la app y no vienen en el archivo no se
            tocan. Vacío en Foto no borra la imagen.
          </p>
          {hayCambios ? (
            <Button
              type="button"
              className="h-12 w-full"
              onClick={() => setConfirmar(true)}
            >
              Aplicar cambios
            </Button>
          ) : (
            <EmptyView
              titulo="Nada que aplicar"
              detalle="Nombres y fotos ya coinciden. No se agrega ni se borra nada."
            />
          )}
        </div>
      ) : null}

      <DialogQuitarConClave
        abierto={confirmar}
        titulo="¿Aplicar este catálogo?"
        descripcion={
          progreso ||
          "Se actualizan nombres y las fotos que sí cambiaron. Se agregan claves nuevas. No se borra lo capturado ni los esquemas. Escribe tu contraseña y pulsa Sí."
        }
        idCampo="clave-actualizar-catalogo"
        etiquetaSi="Sí, actualizar"
        onNo={() => {
          setConfirmar(false);
          setProgreso("");
        }}
        onConfirmarConClave={aplicar}
      />
    </div>
  );
}

export default function PaginaActualizarCatalogo() {
  return (
    <AsyncGate>
      <ActualizarCatalogo />
    </AsyncGate>
  );
}
