import type { FormaCaptura } from "./forma-captura";
import type { EstiloPdf } from "./pdf-estilo";
import type { OrientacionPdf } from "./pdf-orientacion";

export type EstadoPedido =
  | "borrador"
  | "enviado"
  | "parcial"
  | "recibido"
  | "cancelado";

export type RolUsuario = "admin" | "operador";

export type ClaveModulo =
  | "existencias"
  | "recepcion"
  | "pedidos"
  | "articulos"
  | "configuracion";

export type ModulosUsuario = Record<ClaveModulo, boolean>;

export type EsquemaConteo = string;

export type EsquemaCatalogo = {
  id: string;
  nombre: string;
  tallas: string[];
  /** PDF: compacto o detallado. Vacío = Iza aún no eligió; Guardar lo pide. */
  estiloPdf?: EstiloPdf;
  /** PDF: foto 30 mm junto a la clave verde. Vacío = sin imagen. */
  fotoEnPdf?: boolean;
  /** PDF: carta vertical. Vacío = horizontal. */
  orientacionPdf?: OrientacionPdf;
};

export type Catalogos = {
  esquemas: EsquemaCatalogo[];
  colores: string[];
  tallas: string[];
  especificaciones: string[];
  /** Nombre en el PDF. Vacío = Brinquitos. */
  empresaNombre?: string;
  /** Logo del informe (`data:image/...`). */
  logoDataUrl?: string;
};

export type Sucursal = {
  id: string;
  nombre: string;
};

export type ExistenciaSucursal = {
  sucursalId: string;
  talla: string;
  color: string;
  cantidad: number;
};

export type Producto = {
  id: string;
  sku: string;
  nombre: string;
  /** La ficha ya autorizó este nombre. El catálogo no lo sustituye. */
  nombreAutorizado?: boolean;
  categoria: string;
  unidad: string;
  existencia: number;
  minimo: number;
  ubicacion: string;
  foto?: string;
  /** Hash de los bytes crudos de la foto que subió el Excel. Si coincide, no se vuelve a guardar. */
  fotoArchivo?: string;
  /** Más fotos de la misma prenda. La principal sigue siendo `foto`. */
  fotos?: string[];
  variantes?: Variante[];
  esquemaConteo?: EsquemaConteo;
  /** Cómo se recorre la hoja. Vacío en datos viejos = por talla. */
  formaCaptura?: FormaCaptura;
  tallas?: string[];
  colores?: string[];
  especificaciones?: string[];
  existenciasSucursal?: ExistenciaSucursal[];
  /** Código del proveedor (PDF de pedidos). Vacío = celda vacía. */
  codigoProveedor?: string;
};

export type Variante = {
  talla: string;
  color: string;
  existencia: number;
};

export type LineaPedido = {
  productoId: string;
  cantidad: number;
  recibido: number;
  costoUnitario: number;
  talla?: string;
  color?: string;
  sucursalId?: string;
  sucursalNombre?: string;
};

export type Pedido = {
  id: string;
  folio: string;
  proveedor: string;
  fecha: string;
  estado: EstadoPedido;
  notas: string;
  lineas: LineaPedido[];
  userId: string;
  userName: string;
  autorizadoPorId?: string;
  autorizadoPorNombre?: string;
  autorizadoEn?: string;
};

export type Recepcion = {
  id: string;
  pedidoId: string;
  fecha: string;
  lineas: { productoId: string; cantidad: number }[];
  userId: string;
  userName: string;
};

export type UsuarioPublico = {
  id: string;
  username: string;
  nombre: string;
  rol: RolUsuario;
  modulos: ModulosUsuario;
};

export type TipoMovimiento =
  | "retiro"
  | "conteo"
  | "recepcion"
  | "pedido"
  | "cierre";

export type Movimiento = {
  id: string;
  tipo: TipoMovimiento;
  productoId?: string;
  productoNombre?: string;
  cantidad: number;
  existenciaAntes?: number;
  existenciaDespues?: number;
  pedidoId?: string;
  userId: string;
  userName: string;
  timestamp: string;
  nota: string;
  talla?: string;
  color?: string;
  sucursalId?: string;
  sucursalNombre?: string;
  sesionId?: string;
};

export type Guardado = {
  timestamp: string;
  userId: string;
  userName: string;
};

export type { ModuloSesion, SesionCaptura } from "./sesion-captura";

export type AppStatus = "loading" | "ready" | "error";
