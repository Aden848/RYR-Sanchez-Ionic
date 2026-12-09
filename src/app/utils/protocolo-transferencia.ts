// Unidad V (Rafael Estevez): formato de los datos que se envían y reciben por Bluetooth BLE.
//
// Se usa el servicio "UART sobre BLE" de Nordic (Nordic UART Service), que es el estándar más
// común para mandar texto entre un teléfono y otro dispositivo BLE (impresoras portátiles,
// módulos ESP32, la app nRF Connect, etc.).
//
// Cada mensaje es un JSON en una sola línea que termina en "\n". Como BLE solo deja mandar
// pocos bytes por escritura (20 bytes con el MTU por defecto), el mensaje se divide en
// fragmentos y el receptor los vuelve a unir hasta encontrar el "\n".
//
// Este archivo no depende de Angular ni de Capacitor, para poder probarlo en Node
// (ver pruebas/prueba-protocolo-transferencia.mjs).

/** Servicio UART de Nordic. */
export const SERVICIO_UART = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
/** Característica donde el teléfono ESCRIBE (envío de datos). */
export const CARACTERISTICA_ENVIO = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
/** Característica que NOTIFICA al teléfono (recepción de datos). */
export const CARACTERISTICA_RECEPCION = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

/** Bytes por escritura con el MTU por defecto de BLE (23 - 3 de cabecera). */
export const TAMANO_FRAGMENTO = 20;

/** Tamaño máximo aceptado para un mensaje recibido (evita llenar la memoria). */
export const TAMANO_MAXIMO_MENSAJE = 64 * 1024;

const FIN_DE_MENSAJE = 10; // "\n"

export type TipoContenido = 'resumen' | 'clientes' | 'prestamos' | 'texto';

export interface MensajeTransferencia {
  /** Versión del formato. */
  v: 1;
  tipo: TipoContenido;
  origen: string;
  /** Fecha de creación en formato ISO. */
  fecha: string;
  datos: unknown;
}

export const NOMBRE_CONTENIDO: Record<TipoContenido, string> = {
  resumen: 'Resumen de cartera',
  clientes: 'Lista de clientes',
  prestamos: 'Lista de préstamos',
  texto: 'Mensaje de texto',
};

export function crearMensaje(tipo: TipoContenido, datos: unknown, origen = 'R Y R Sánchez'): MensajeTransferencia {
  return { v: 1, tipo, origen, fecha: new Date().toISOString(), datos };
}

/** Convierte el mensaje a bytes (JSON + "\n"). */
export function codificarMensaje(mensaje: MensajeTransferencia): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(mensaje) + '\n');
}

/** Divide los bytes en fragmentos del tamaño que acepta BLE. */
export function dividirEnFragmentos(bytes: Uint8Array, tamano = TAMANO_FRAGMENTO): Uint8Array[] {
  if (tamano < 1) {
    throw new Error('El tamaño del fragmento debe ser mayor que 0');
  }

  const fragmentos: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += tamano) {
    fragmentos.push(bytes.slice(i, i + tamano));
  }
  return fragmentos;
}

/** Revisa que un objeto recibido tenga el formato esperado. */
export function esMensajeValido(valor: unknown): valor is MensajeTransferencia {
  if (!valor || typeof valor !== 'object') return false;
  const m = valor as Record<string, unknown>;
  const tipo = m['tipo'];
  return (
    m['v'] === 1 &&
    typeof tipo === 'string' &&
    Object.prototype.hasOwnProperty.call(NOMBRE_CONTENIDO, tipo) &&
    typeof m['fecha'] === 'string' &&
    'datos' in m
  );
}

export type ResultadoRecepcion =
  | { ok: true; mensaje: MensajeTransferencia; bytes: number }
  | { ok: false; error: string; bytes: number };

/**
 * Une los fragmentos que llegan por notificaciones BLE.
 * Cada vez que se completa una línea, devuelve el mensaje (o el error si no es válido).
 */
export class ReensambladorMensajes {
  private bufer: number[] = [];

  agregar(fragmento: Uint8Array): ResultadoRecepcion[] {
    const resultados: ResultadoRecepcion[] = [];

    for (const byte of fragmento) {
      if (byte !== FIN_DE_MENSAJE) {
        this.bufer.push(byte);

        if (this.bufer.length > TAMANO_MAXIMO_MENSAJE) {
          resultados.push({ ok: false, error: 'El mensaje recibido es demasiado grande', bytes: this.bufer.length });
          this.bufer = [];
        }
        continue;
      }

      const bytes = this.bufer.length;
      const texto = new TextDecoder().decode(new Uint8Array(this.bufer)).trim();
      this.bufer = [];

      if (!texto) continue;

      try {
        const valor: unknown = JSON.parse(texto);
        if (esMensajeValido(valor)) {
          resultados.push({ ok: true, mensaje: valor, bytes });
        } else {
          resultados.push({ ok: false, error: 'Los datos recibidos no tienen el formato de R Y R Sánchez', bytes });
        }
      } catch {
        // Si otro dispositivo manda texto simple (por ejemplo desde nRF Connect), se acepta como texto.
        resultados.push({
          ok: true,
          mensaje: { v: 1, tipo: 'texto', origen: 'Dispositivo externo', fecha: new Date().toISOString(), datos: texto },
          bytes,
        });
      }
    }

    return resultados;
  }

  /** Bytes recibidos que todavía no forman un mensaje completo. */
  get pendientes(): number {
    return this.bufer.length;
  }

  reiniciar(): void {
    this.bufer = [];
  }
}

/** Texto corto para mostrar en el historial a partir del contenido del mensaje. */
export function describirContenido(mensaje: MensajeTransferencia): string {
  const datos = mensaje.datos;

  if (mensaje.tipo === 'texto') {
    const texto = String(datos);
    return texto.length > 60 ? texto.slice(0, 57) + '…' : texto;
  }

  if (Array.isArray(datos)) {
    return `${datos.length} registro${datos.length === 1 ? '' : 's'}`;
  }

  if (mensaje.tipo === 'resumen' && datos && typeof datos === 'object') {
    const r = datos as Record<string, unknown>;
    return `${r['clientesActivos'] ?? 0} clientes activos · ${r['prestamosActivos'] ?? 0} préstamos activos`;
  }

  return NOMBRE_CONTENIDO[mensaje.tipo];
}
