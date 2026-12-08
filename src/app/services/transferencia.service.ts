// Unidad V (Rafael Estevez): envío y recepción de datos por Bluetooth BLE e historial.
//
// Usa la conexión que maneja BluetoothService (Aden) y guarda cada envío o recepción
// en Ionic Storage para que el historial se mantenga aunque se cierre la app.
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { BleClient } from '@capacitor-community/bluetooth-le';

import { BluetoothService } from './bluetooth.service';
import { DatosService } from './datos.service';
import { StorageService } from './storage.service';
import {
  CARACTERISTICA_ENVIO,
  CARACTERISTICA_RECEPCION,
  MensajeTransferencia,
  NOMBRE_CONTENIDO,
  ReensambladorMensajes,
  ResultadoRecepcion,
  SERVICIO_UART,
  TipoContenido,
  codificarMensaje,
  crearMensaje,
  describirContenido,
  dividirEnFragmentos,
} from '../utils/protocolo-transferencia';

export interface RegistroTransferencia {
  id: string;
  /** Fecha en formato ISO. */
  fecha: string;
  direccion: 'enviado' | 'recibido';
  estado: 'exito' | 'error';
  contenido: string;
  detalle: string;
  dispositivo: string;
  bytes: number;
  /** true cuando fue una prueba local sin dispositivo. */
  simulado?: boolean;
}

export interface ResultadoOperacion {
  ok: boolean;
  mensaje: string;
}

/** Nombre del dispositivo usado en las pruebas sin Bluetooth. */
export const DISPOSITIVO_PRUEBA = 'Prueba local (sin dispositivo)';

const CLAVE_HISTORIAL = 'ryr_historial_transferencias';
const MAXIMO_REGISTROS = 50;

@Injectable({ providedIn: 'root' })
export class TransferenciaService {
  private readonly bluetooth = inject(BluetoothService);
  private readonly datos = inject(DatosService);
  private readonly storage = inject(StorageService);

  readonly historial = signal<RegistroTransferencia[]>([]);
  readonly enviando = signal(false);
  readonly escuchando = signal(false);
  readonly ultimoRecibido = signal<MensajeTransferencia | null>(null);
  /** Aviso para la pantalla cuando llegan datos o falla la recepción. */
  readonly aviso = signal<{ ok: boolean; mensaje: string; id: number } | null>(null);

  readonly totalEnviados = computed(() => this.historial().filter(r => r.direccion === 'enviado' && r.estado === 'exito').length);
  readonly totalRecibidos = computed(() => this.historial().filter(r => r.direccion === 'recibido' && r.estado === 'exito').length);
  readonly totalErrores = computed(() => this.historial().filter(r => r.estado === 'error').length);

  readonly listo: Promise<void>;

  private readonly reensamblador = new ReensambladorMensajes();
  private dispositivoEscuchado: string | null = null;
  private contadorAvisos = 0;
  private colaGuardado = Promise.resolve();

  constructor() {
    this.listo = this.cargarHistorial();

    // Si se pierde la conexión Bluetooth, la recepción se detiene sola.
    effect(() => {
      if (!this.bluetooth.conectado() && this.escuchando()) {
        this.escuchando.set(false);
        this.dispositivoEscuchado = null;
        this.reensamblador.reiniciar();
      }
    });
  }

  // ---------------------------------------------------------------- historial

  private async cargarHistorial(): Promise<void> {
    try {
      const guardado = await this.storage.obtener<RegistroTransferencia[]>(CLAVE_HISTORIAL);
      this.historial.set(Array.isArray(guardado) ? guardado : []);
    } catch {
      this.historial.set([]);
    }
  }

  private registrar(registro: Omit<RegistroTransferencia, 'id' | 'fecha'>): void {
    const completo: RegistroTransferencia = {
      ...registro,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fecha: new Date().toISOString(),
    };

    this.historial.update(lista => [completo, ...lista].slice(0, MAXIMO_REGISTROS));
    this.guardarHistorial();
  }

  private guardarHistorial(): void {
    const copia = this.historial();
    // Los guardados se hacen en orden para que uno viejo no pise a uno nuevo.
    this.colaGuardado = this.colaGuardado
      .then(() => this.storage.guardar(CLAVE_HISTORIAL, copia))
      .catch(() => undefined);
  }

  async borrarHistorial(): Promise<void> {
    this.historial.set([]);
    await this.colaGuardado;
    await this.storage.eliminar(CLAVE_HISTORIAL);
  }

  // ------------------------------------------------------------------- envío

  /** Datos de la app que se pueden enviar. */
  construirDatos(tipo: TipoContenido, texto = ''): unknown {
    switch (tipo) {
      case 'resumen':
        return {
          negocio: 'R Y R Sánchez',
          clientesActivos: this.datos.clientesActivos,
          prestamosActivos: this.datos.prestamosActivos,
          capitalPendiente: this.datos.capitalPendiente,
          interesesPendientes: this.datos.interesesPendientes,
        };
      case 'clientes':
        return this.datos.clientes.map(c => ({ codigo: c.codigo, nombre: c.nombre, estado: c.estado }));
      case 'prestamos':
        return this.datos.prestamos.map(p => ({
          codigo: p.codigo,
          cliente: p.cliente,
          capital: p.capital,
          cuotas: `${p.cuotasPagadas}/${p.cuotasTotales}`,
          estado: p.estado,
        }));
      case 'texto':
        return texto;
    }
  }

  /** Envía los datos elegidos al dispositivo conectado por Bluetooth. */
  async enviar(tipo: TipoContenido, texto = ''): Promise<ResultadoOperacion> {
    const id = this.bluetooth.conectado();
    const nombre = this.nombreDispositivo(id);
    const contenido = NOMBRE_CONTENIDO[tipo];

    if (!id) {
      return { ok: false, mensaje: 'Primero conecta un dispositivo Bluetooth' };
    }
    if (tipo === 'texto' && !texto.trim()) {
      return { ok: false, mensaje: 'Escribe un mensaje antes de enviarlo' };
    }
    if (this.enviando()) {
      return { ok: false, mensaje: 'Espera a que termine el envío anterior' };
    }

    const mensaje = crearMensaje(tipo, this.construirDatos(tipo, texto.trim()));
    const bytes = codificarMensaje(mensaje);
    this.enviando.set(true);

    try {
      for (const fragmento of dividirEnFragmentos(bytes)) {
        await BleClient.write(id, SERVICIO_UART, CARACTERISTICA_ENVIO, aDataView(fragmento));
      }

      this.registrar({
        direccion: 'enviado',
        estado: 'exito',
        contenido,
        detalle: describirContenido(mensaje),
        dispositivo: nombre,
        bytes: bytes.length,
      });
      return { ok: true, mensaje: `${contenido} enviado a ${nombre}` };
    } catch (error) {
      const detalle = traducirError(error);
      this.registrar({ direccion: 'enviado', estado: 'error', contenido, detalle, dispositivo: nombre, bytes: bytes.length });
      return { ok: false, mensaje: `No se pudo enviar: ${detalle}` };
    } finally {
      this.enviando.set(false);
    }
  }

  // --------------------------------------------------------------- recepción

  /** Empieza a escuchar los datos que manda el dispositivo conectado. */
  async iniciarRecepcion(): Promise<ResultadoOperacion> {
    const id = this.bluetooth.conectado();

    if (!id) {
      return { ok: false, mensaje: 'Primero conecta un dispositivo Bluetooth' };
    }
    if (this.escuchando()) {
      return { ok: true, mensaje: 'Ya se están recibiendo datos' };
    }

    try {
      this.reensamblador.reiniciar();
      await BleClient.startNotifications(id, SERVICIO_UART, CARACTERISTICA_RECEPCION, valor => {
        this.procesarResultados(this.reensamblador.agregar(deDataView(valor)), this.nombreDispositivo(id), false);
      });

      this.dispositivoEscuchado = id;
      this.escuchando.set(true);
      return { ok: true, mensaje: 'Recepción activada. Esperando datos…' };
    } catch (error) {
      const detalle = traducirError(error);
      this.registrar({
        direccion: 'recibido',
        estado: 'error',
        contenido: 'Recepción de datos',
        detalle,
        dispositivo: this.nombreDispositivo(id),
        bytes: 0,
      });
      return { ok: false, mensaje: `No se pudo activar la recepción: ${detalle}` };
    }
  }

  async detenerRecepcion(): Promise<ResultadoOperacion> {
    const id = this.dispositivoEscuchado;
    this.escuchando.set(false);
    this.dispositivoEscuchado = null;
    this.reensamblador.reiniciar();

    if (!id) {
      return { ok: true, mensaje: 'Recepción detenida' };
    }

    try {
      await BleClient.stopNotifications(id, SERVICIO_UART, CARACTERISTICA_RECEPCION);
      return { ok: true, mensaje: 'Recepción detenida' };
    } catch (error) {
      return { ok: false, mensaje: `La recepción se detuvo con un aviso: ${traducirError(error)}` };
    }
  }

  private procesarResultados(resultados: ResultadoRecepcion[], dispositivo: string, simulado: boolean): void {
    for (const resultado of resultados) {
      if (resultado.ok) {
        const contenido = NOMBRE_CONTENIDO[resultado.mensaje.tipo];
        this.ultimoRecibido.set(resultado.mensaje);
        this.registrar({
          direccion: 'recibido',
          estado: 'exito',
          contenido,
          detalle: describirContenido(resultado.mensaje),
          dispositivo,
          bytes: resultado.bytes,
          simulado,
        });
        this.avisar(true, `${contenido} recibido de ${dispositivo}`);
      } else {
        this.registrar({
          direccion: 'recibido',
          estado: 'error',
          contenido: 'Datos no válidos',
          detalle: resultado.error,
          dispositivo,
          bytes: resultado.bytes,
          simulado,
        });
        this.avisar(false, resultado.error);
      }
    }
  }

  // ------------------------------------------------------------ prueba local

  /**
   * Prueba sin dispositivo: hace el mismo proceso que un envío real (crear el mensaje,
   * dividirlo en fragmentos de 20 bytes) y lo pasa directo al receptor, como si el
   * dispositivo lo devolviera. Sirve para comprobar la pantalla y el historial sin
   * tener un periférico BLE. Queda marcado como "prueba" en el historial.
   */
  async probarSinDispositivo(tipo: TipoContenido, texto = ''): Promise<ResultadoOperacion> {
    if (tipo === 'texto' && !texto.trim()) {
      return { ok: false, mensaje: 'Escribe un mensaje antes de enviarlo' };
    }

    const contenido = NOMBRE_CONTENIDO[tipo];
    const mensaje = crearMensaje(tipo, this.construirDatos(tipo, texto.trim()));
    const bytes = codificarMensaje(mensaje);
    const fragmentos = dividirEnFragmentos(bytes);

    this.enviando.set(true);
    try {
      // Pequeña pausa para que se vea el estado "Enviando…".
      await new Promise(resolve => setTimeout(resolve, 600));

      this.registrar({
        direccion: 'enviado',
        estado: 'exito',
        contenido,
        detalle: `${describirContenido(mensaje)} · ${fragmentos.length} fragmentos`,
        dispositivo: DISPOSITIVO_PRUEBA,
        bytes: bytes.length,
        simulado: true,
      });

      const receptor = new ReensambladorMensajes();
      const resultados = fragmentos.flatMap(f => receptor.agregar(f));
      this.procesarResultados(resultados, DISPOSITIVO_PRUEBA, true);

      const correcto = resultados.length === 1 && resultados[0].ok;
      return correcto
        ? { ok: true, mensaje: `Prueba correcta: ${contenido} enviado y recibido (${bytes.length} bytes)` }
        : { ok: false, mensaje: 'La prueba falló: el mensaje no se recibió igual' };
    } finally {
      this.enviando.set(false);
    }
  }

  // ------------------------------------------------------------------ ayudas

  private nombreDispositivo(id: string | null): string {
    if (!id) return 'Sin dispositivo';
    return this.bluetooth.dispositivos().find(d => d.id === id)?.nombre ?? 'Dispositivo Bluetooth';
  }

  private avisar(ok: boolean, mensaje: string): void {
    this.aviso.set({ ok, mensaje, id: ++this.contadorAvisos });
  }
}

function aDataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function deDataView(valor: DataView): Uint8Array {
  return new Uint8Array(valor.buffer, valor.byteOffset, valor.byteLength);
}

/** Convierte los errores de Bluetooth en mensajes que entiende el usuario. */
export function traducirError(error: unknown): string {
  const texto = String((error as { message?: string })?.message ?? error);
  const t = texto.toLowerCase();

  if (t.includes('not connected') || t.includes('disconnected')) {
    return 'el dispositivo se desconectó';
  }
  if (t.includes('service') && (t.includes('not found') || t.includes('no services'))) {
    return 'el dispositivo no tiene el servicio de transferencia (UART BLE)';
  }
  if (t.includes('characteristic') && t.includes('not found')) {
    return 'el dispositivo no permite esta operación';
  }
  if (t.includes('origin is not allowed') || t.includes('securityerror')) {
    return 'el navegador no dio permiso para usar este servicio Bluetooth';
  }
  if (t.includes('timeout') || t.includes('timed out')) {
    return 'el dispositivo tardó demasiado en responder';
  }
  if (t.includes('bluetooth') && (t.includes('disabled') || t.includes('not enabled') || t.includes('off'))) {
    return 'el Bluetooth del teléfono está apagado';
  }
  if (t.includes('permission') || t.includes('not allowed')) {
    return 'falta el permiso de Bluetooth';
  }
  return texto || 'error desconocido';
}
