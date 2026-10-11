"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyView } from "@/components/status-views";
import {
  alternarDeCatalogo,
  estaElegido,
  opcionesTallaArticulo,
  resumenConteo,
  textoLista,
} from "@/lib/asignacion-articulo";
import {
  FORMAS_CAPTURA,
  ayudaFormaCaptura,
  errorFormaCaptura,
  etiquetaFormaCaptura,
  parseFormaCaptura,
  type FormaCaptura,
} from "@/lib/forma-captura";
import {
  tituloEtiqueta,
  tituloTalla,
} from "@/lib/titulo-etiqueta";
import { ordenarEsquemasPorNombre } from "@/lib/catalogos";
import type { Catalogos } from "@/lib/types";

function ChipCatalogo({
  items,
  elegidos,
  onToggle,
  vacio,
  tipo = "titulo",
}: {
  items: string[];
  elegidos: string[];
  onToggle: (valor: string) => void;
  vacio: string;
  tipo?: "titulo" | "talla";
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        {vacio}
      </p>
    );
  }
  const mostrar = tipo === "talla" ? tituloTalla : tituloEtiqueta;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const activo = estaElegido(elegidos, item);
        return (
          <Button
            key={item}
            type="button"
            variant={activo ? "default" : "outline"}
            className="h-11 min-w-11"
            aria-pressed={activo}
            onClick={() => onToggle(item)}
          >
            {mostrar(item)}
          </Button>
        );
      })}
    </div>
  );
}

export type AsignacionEsquema = {
  esquemaConteo: string;
  formaCaptura: FormaCaptura;
  colores: string[];
  tallas: string[];
  especificaciones: string[];
};

export function DialogAgregarEsquemas({
  abierto,
  catalogos,
  inicial,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean;
  catalogos: Catalogos;
  inicial: AsignacionEsquema;
  onCerrar: () => void;
  onGuardar: (asignacion: AsignacionEsquema, password: string) => Promise<void>;
}) {
  const [esquemaId, setEsquemaId] = useState(inicial.esquemaConteo);
  const [colores, setColores] = useState(inicial.colores);
  const [tallas, setTallas] = useState(inicial.tallas);
  const [especificaciones, setEspecificaciones] = useState(
    inicial.especificaciones,
  );
  const [formaCaptura, setFormaCaptura] = useState<FormaCaptura>(
    parseFormaCaptura(inicial.formaCaptura),
  );
  const [paso, setPaso] = useState<"elegir" | "clave">("elegir");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const opcionesTalla = opcionesTallaArticulo(catalogos, esquemaId);
  const resumen = resumenConteo(
    catalogos,
    esquemaId,
    colores,
    tallas,
    especificaciones,
  );

  function aplicarEsquema(id: string) {
    setEsquemaId(id);
    const opciones = opcionesTallaArticulo(catalogos, id);
    const delEsquema = catalogos.esquemas.find((e) => e.id === id)?.tallas ?? [];
    if (id === inicial.esquemaConteo && inicial.tallas.length) {
      setTallas(inicial.tallas.filter((t) => estaElegido(opciones, t)));
      return;
    }
    setTallas(delEsquema.filter((t) => estaElegido(opciones, t)));
  }

  function resetAlCerrar() {
    setPaso("elegir");
    setPassword("");
    setError("");
    setGuardando(false);
    onCerrar();
  }

  function pedirClave() {
    if (catalogos.esquemas.length === 0) {
      setError("No hay esquemas. Ármalos en Configuración.");
      return;
    }
    if (!esquemaId) {
      setError("Elige el esquema que mejor le queda a este artículo.");
      return;
    }
    const errorForma = errorFormaCaptura(
      formaCaptura,
      colores,
      tallas,
      especificaciones,
    );
    if (errorForma) {
      setError(errorForma);
      return;
    }
    setError("");
    setPassword("");
    setPaso("clave");
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (!password) {
      setError("Escribe tu contraseña.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await onGuardar(
        {
          esquemaConteo: esquemaId,
          formaCaptura,
          colores,
          tallas,
          especificaciones,
        },
        password,
      );
      resetAlCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(open) => {
        if (!open) resetAlCerrar();
      }}
    >
      <DialogContent className="top-3 flex max-h-[calc(100dvh-9rem-env(safe-area-inset-bottom,0px)-1.25rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:top-1/2 sm:max-h-[calc(100dvh-6rem)] sm:max-w-lg sm:-translate-y-1/2">
        {paso === "elegir" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <DialogHeader className="space-y-2 p-4 pb-2 text-left">
              <DialogTitle>Agregar esquemas</DialogTitle>
              <DialogDescription>
                Elige el esquema ya armado en Configuración que mejor le queda a
                este artículo, y cómo se captura. Es el mismo para existencias,
                pedidos y recepción. Al guardar el esquema también se guarda la
                ficha: clave, nombre, código de proveedor e imágenes.
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
              {catalogos.esquemas.length === 0 ? (
                <EmptyView
                  titulo="No hay esquemas"
                  detalle="Ármalos en Configuración. Aquí solo se elige, no se crea uno nuevo."
                />
              ) : (
                <section className="space-y-2">
                  <Label>Esquema que mejor le queda</Label>
                  <div className="flex flex-col gap-2">
                    {ordenarEsquemasPorNombre(catalogos.esquemas).map((e) => (
                      <Button
                        key={e.id}
                        type="button"
                        variant={e.id === esquemaId ? "default" : "outline"}
                        className="h-11 w-full justify-start"
                        aria-pressed={e.id === esquemaId}
                        onClick={() => aplicarEsquema(e.id)}
                      >
                        {e.nombre}
                      </Button>
                    ))}
                  </div>
                </section>
              )}

              {esquemaId ? (
                <>
                  <section className="space-y-2">
                    <Label>Cómo se captura</Label>
                    <p className="text-xs text-muted-foreground">
                      {ayudaFormaCaptura(formaCaptura)}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {FORMAS_CAPTURA.map((forma) => (
                        <Button
                          key={forma}
                          type="button"
                          variant={forma === formaCaptura ? "default" : "outline"}
                          className="h-11 w-full justify-start"
                          aria-pressed={forma === formaCaptura}
                          onClick={() => setFormaCaptura(forma)}
                        >
                          {etiquetaFormaCaptura(forma)}
                        </Button>
                      ))}
                    </div>
                  </section>
                  <section className="space-y-2">
                    <Label>Colores de este artículo</Label>
                    <ChipCatalogo
                      items={catalogos.colores}
                      elegidos={colores}
                      onToggle={(valor) =>
                        setColores(
                          alternarDeCatalogo(catalogos.colores, colores, valor),
                        )
                      }
                      vacio="No hay colores en Configuración. Ármalos ahí."
                    />
                  </section>
                  <section className="space-y-2">
                    <Label>Tallas de este artículo</Label>
                    <ChipCatalogo
                      items={opcionesTalla}
                      elegidos={tallas}
                      tipo="talla"
                      onToggle={(valor) =>
                        setTallas(
                          alternarDeCatalogo(opcionesTalla, tallas, valor),
                        )
                      }
                      vacio="Este esquema no usa talla. Solo color y cantidad."
                    />
                  </section>
                  <section className="space-y-2">
                    <Label>Especificaciones</Label>
                    <ChipCatalogo
                      items={catalogos.especificaciones}
                      elegidos={especificaciones}
                      onToggle={(valor) =>
                        setEspecificaciones(
                          alternarDeCatalogo(
                            catalogos.especificaciones,
                            especificaciones,
                            valor,
                          ),
                        )
                      }
                      vacio="No hay especificaciones en Configuración. Se puede guardar sin ellas."
                    />
                  </section>
                  <aside className="space-y-1 rounded-xl bg-teal-50 p-3 text-sm text-teal-950 ring-1 ring-teal-200">
                    <p className="font-semibold">Así se cuenta</p>
                    <p>{resumen.esquemaNombre}</p>
                    <p>Captura: {etiquetaFormaCaptura(formaCaptura)}</p>
                    <p>
                      Colores: {textoLista(resumen.colores, "ninguno aún")}
                    </p>
                    <p>
                      {resumen.sinTalla
                        ? "Tallas: no usa talla."
                        : `Tallas: ${textoLista(resumen.tallas, "")}`}
                    </p>
                  </aside>
                </>
              ) : null}

              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter className="flex-row gap-2 border-t p-4 sm:justify-stretch">
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1"
                onClick={resetAlCerrar}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="h-11 flex-1"
                disabled={catalogos.esquemas.length === 0}
                onClick={pedirClave}
              >
                Continuar
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={(e) => void confirmar(e)} className="grid gap-4 p-4">
            <DialogHeader className="text-left">
              <DialogTitle>Guardar esquema</DialogTitle>
              <DialogDescription>
                Vas a guardar {resumen.esquemaNombre} y la ficha para
                existencias, pedidos y recepción. Escribe tu contraseña de
                administradora. Si te equivocas, no se guarda.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="clave-agregar-esquema">Tu contraseña</Label>
              <Input
                id="clave-agregar-esquema"
                type="password"
                autoComplete="current-password"
                className="h-11"
                autoFocus
                value={password}
                aria-invalid={Boolean(error)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError("");
                }}
              />
              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter className="sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full sm:w-auto"
                disabled={guardando}
                onClick={() => {
                  setPaso("elegir");
                  setPassword("");
                  setError("");
                }}
              >
                Atrás
              </Button>
              <Button
                type="submit"
                className="h-11 w-full sm:w-auto"
                disabled={guardando}
              >
                {guardando ? "Comprobando…" : "Guardar esquema"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
