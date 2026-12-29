import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StorageService } from './storage.service';
import { NetworkService } from './network.service';

export interface Cliente {
  id: number;
  nombre: string;
  codigo: string;
  telefono: string;
  estado: 'Activo' | 'Inactivo';
}

export interface Prestamo {
  codigo: string;
  cliente: string;
  capital: number;
  intereses: number;
  cuotasPagadas: number;
  cuotasTotales: number;
  estado: 'Activo' | 'Pagado' | 'Atrasado';
  modalidad?: 'mensual';
}
interface DatosLocales {
  clientes: Cliente[];
  prestamos: Prestamo[];
  siguienteId: number;
  pendientes: boolean;
  // AP4 (Rafael): se guardan para mostrarlos aunque se reinicie la app.
  cambiosPendientes?: number;
  ultimaSincronizacion?: string | null;
}

/** Estado de la sincronización que se muestra en la interfaz. */
export type EstadoSincronizacion =
  | 'al-dia' // no hay cambios por enviar
  | 'pendiente' // hay cambios guardados en el teléfono que faltan por enviar
  | 'sincronizando' // se están enviando al servidor
  | 'error'; // el envío falló; hay un reintento programado

/** Resultado de una sincronización pedida por el usuario (pull-to-refresh o botón). */
export type ResultadoSincronizacion = 'sincronizado' | 'sin-conexion' | 'error';

/**
 * Espera antes de cada reintento cuando el servidor no responde:
 * 5 s, 10 s, 20 s, 40 s y luego cada 60 s mientras haya conexión.
 */
export const ESPERAS_REINTENTO_MS = [5000, 10000, 20000, 40000, 60000];

/** Tiempo que se espera después de un cambio para agrupar varios en un solo envío. */
export const ESPERA_AGRUPAR_CAMBIOS_MS = 1500;

@Injectable({ providedIn: 'root' })
export class DatosService {
  private readonly storage = inject(StorageService);
  private readonly red = inject(NetworkService);
  private readonly servidor = DatosService.urlServidor();

  private sincronizando = false;
  private revision = 0;

  private readonly clave = 'ryr_datos_locales';
  private siguienteId = 7;
  private colaGuardado = Promise.resolve();

  pendientes = false;
  errorAlmacenamiento = false;

  // ---- AP4 (Rafael): estado visible de la sincronización (signals) ----
  /** Fecha de la última sincronización confirmada por el servidor. */
  readonly ultimaSincronizacion = signal<Date | null>(null);
  /** Cambios guardados en el teléfono que todavía no llegan al servidor. */
  readonly cambiosPendientes = signal(0);
  /** Intentos fallidos seguidos (se reinicia al sincronizar con éxito). */
  readonly intentosFallidos = signal(0);
  /** Hora del próximo reintento automático, si hay uno programado. */
  readonly proximoReintento = signal<Date | null>(null);
  private readonly enviando = signal(false);
  private readonly ultimoEnvioFallo = signal(false);

  readonly estadoSincronizacion = computed<EstadoSincronizacion>(() => {
    if (this.enviando()) {
      return 'sincronizando';
    }
    if (this.cambiosPendientes() === 0) {
      return 'al-dia';
    }
    return this.ultimoEnvioFallo() ? 'error' : 'pendiente';
  });

  private temporizadorReintento: ReturnType<typeof setTimeout> | null = null;
  private temporizadorCambios: ReturnType<typeof setTimeout> | null = null;

  clientes: Cliente[] = [
    { id: 1, nombre: 'Juan Pérez', codigo: 'CLI-001', telefono: '809-555-0101', estado: 'Activo' },
    { id: 2, nombre: 'María Rodríguez', codigo: 'CLI-002', telefono: '809-555-0102', estado: 'Activo' },
    { id: 3, nombre: 'Carlos Martínez', codigo: 'CLI-003', telefono: '829-555-0103', estado: 'Inactivo' },
    { id: 4, nombre: 'Ana González', codigo: 'CLI-004', telefono: '849-555-0104', estado: 'Activo' },
    { id: 5, nombre: 'Luis Fernández', codigo: 'CLI-005', telefono: '809-555-0105', estado: 'Activo' },
    { id: 6, nombre: 'Rosa Jiménez', codigo: 'CLI-006', telefono: '829-555-0106', estado: 'Inactivo' },
  ];

  prestamos: Prestamo[] = [
    { codigo: 'PRE-001', cliente: 'Juan Pérez', capital: 10000, intereses: 2000, cuotasPagadas: 4, cuotasTotales: 12, estado: 'Activo' },
    { codigo: 'PRE-002', cliente: 'María Rodríguez', capital: 15000, intereses: 3000, cuotasPagadas: 9, cuotasTotales: 12, estado: 'Activo' },
    { codigo: 'PRE-003', cliente: 'Carlos Martínez', capital: 8000, intereses: 0, cuotasPagadas: 10, cuotasTotales: 10, estado: 'Pagado' },
    { codigo: 'PRE-004', cliente: 'Ana González', capital: 20000, intereses: 4500, cuotasPagadas: 2, cuotasTotales: 18, estado: 'Atrasado' },
  ];

  readonly listo: Promise<void>;

  constructor() {
    this.listo = this.cargarDatos();

    effect(() => {
      const conectado = this.red.conectado();

      if (conectado === true) {
        // Al recuperar la conexión se envían los pendientes de inmediato.
        this.cancelarReintento();
        this.intentosFallidos.set(0);
        void this.listo
          .then(() => this.sincronizarPendientes())
          .catch(error => console.error(error));
      } else if (conectado === false) {
        // Sin conexión no tiene sentido reintentar: se espera a que vuelva.
        this.cancelarReintento();
      }
    });
  }

  /**
   * Dirección del servidor de sincronización (puerto 3002).
   * - Navegador: el mismo equipo desde donde se abrió la app
   *   (localhost en la PC, o la IP de la PC si se abre desde el celular por WiFi).
   * - Emulador de Android: 10.0.2.2 es la PC que corre el emulador.
   * - Se puede cambiar guardando otra dirección en localStorage con la clave "ryr_servidor".
   */
  static urlServidor(): string {
    try {
      const guardada = globalThis.localStorage?.getItem('ryr_servidor');
      if (guardada) {
        return guardada.replace(/\/+$/, '');
      }
    } catch {
      // localStorage no disponible: se usa la dirección por defecto.
    }

    const host = globalThis.location?.hostname || '127.0.0.1';
    if (Capacitor.getPlatform() === 'android' && (host === 'localhost' || host === '127.0.0.1')) {
      return 'http://10.0.2.2:3002';
    }
    return `http://${host}:3002`;
  }

  // AP4: recuperar datos guardados localmente.
  private async cargarDatos(): Promise<void> {
    try {
      const datos = await this.storage.obtener<DatosLocales>(this.clave);

      if (datos) {
        this.clientes = datos.clientes;
        this.prestamos = datos.prestamos;
        this.siguienteId = datos.siguienteId;
        this.pendientes = datos.pendientes;
        this.cambiosPendientes.set(datos.pendientes ? Math.max(datos.cambiosPendientes ?? 1, 1) : 0);
        this.ultimaSincronizacion.set(datos.ultimaSincronizacion ? new Date(datos.ultimaSincronizacion) : null);
      } else {
        await this.storage.guardar(this.clave, this.obtenerEstado());
      }

      console.log('Almacenamiento local inicializado');
    } catch (error) {
      this.errorAlmacenamiento = true;
      console.error('Error al cargar datos locales:', error);
      throw error;
    }
  }

  // Crear una copia independiente de los datos.
  private obtenerEstado(): DatosLocales {
    return {
      clientes: this.clientes.map(c => ({ ...c })),
      prestamos: this.prestamos.map(p => ({ ...p })),
      siguienteId: this.siguienteId,
      pendientes: this.pendientes,
      cambiosPendientes: this.cambiosPendientes(),
      ultimaSincronizacion: this.ultimaSincronizacion()?.toISOString() ?? null,
    };
  }

  // Guardar los cambios en orden y sin depender de Internet.
  private guardarCambios(): void {
    this.revision++;
    this.pendientes = true;
    this.cambiosPendientes.update(n => n + 1);
    const estado = this.obtenerEstado();

    this.colaGuardado = this.colaGuardado
      .then(() => this.listo)
      .then(() => this.storage.guardar(this.clave, estado))
      .then(() => {
        this.errorAlmacenamiento = false;
        console.log('Datos guardados localmente');
      })
      .catch(error => {
        this.errorAlmacenamiento = true;
        console.error('Error al guardar datos:', error);
      });

    // AP4 (Rafael): si hay Internet, el cambio se envía solo
    // (se esperan 1,5 s para juntar varios cambios seguidos en un envío).
    this.programarEnvioDeCambios();
  }

  private programarEnvioDeCambios(): void {
    if (this.red.conectado() !== true) {
      return; // sin conexión: se enviará al reconectar
    }
    if (this.temporizadorCambios) {
      clearTimeout(this.temporizadorCambios);
    }
    this.temporizadorCambios = setTimeout(() => {
      this.temporizadorCambios = null;
      void this.sincronizarPendientes();
    }, ESPERA_AGRUPAR_CAMBIOS_MS);
  }

  get clientesActivos(): number {
    return this.clientes.filter(c => c.estado === 'Activo').length;
  }

  get prestamosActivos(): number {
    return this.prestamos.filter(p => p.estado !== 'Pagado').length;
  }

 resumenPrestamo(prestamo: Prestamo) {
  const n = prestamo.cuotasTotales;
  const pagadas = prestamo.estado === 'Pagado'
    ? n
    : prestamo.cuotasPagadas;

  const capital = Math.round(prestamo.capital * 100);
  const intereses = Math.round(prestamo.intereses * 100);

  let capitalRestante = 0;
  let interesesRestantes = 0;
  let proximaCuota = 0;

  if (prestamo.modalidad === 'mensual') {
    const base = Math.floor(capital / n);
    const diferencia = capital % n;
    let saldoCapital = capital;

    for (let i = 0; i < n; i++) {
      const abono = base + (i < diferencia ? 1 : 0);
      const interes = Math.round(saldoCapital / 5);

      if (i >= pagadas) {
        capitalRestante += abono;
        interesesRestantes += interes;

        if (i === pagadas) {
          proximaCuota = abono + interes;
        }
      }

      saldoCapital -= abono;
    }
  } else {
    const pendientes = Math.max(0, n - pagadas);

    capitalRestante = Math.round(capital * pendientes / n);
    interesesRestantes = Math.round(intereses * pendientes / n);

    if (pendientes > 0) {
      proximaCuota =
        capitalRestante + interesesRestantes
        - Math.round(capital * (pendientes - 1) / n)
        - Math.round(intereses * (pendientes - 1) / n);
    }
  }

  return {
    capitalPendiente: capitalRestante / 100,
    interesesPendientes: interesesRestantes / 100,
    saldoPendiente: (capitalRestante + interesesRestantes) / 100,
    proximaCuota: proximaCuota / 100,
  };
}

get capitalPendiente(): number {
  return this.prestamos.reduce(
    (total, p) => total + this.resumenPrestamo(p).capitalPendiente, 0
  );
}

get interesesPendientes(): number {
  return this.prestamos.reduce(
    (total, p) => total + this.resumenPrestamo(p).interesesPendientes, 0
  );
}

  eliminarCliente(id: number): { cliente: Cliente; posicion: number } | null {
    const posicion = this.clientes.findIndex(c => c.id === id);

    if (posicion === -1) {
      return null;
    }

    const [cliente] = this.clientes.splice(posicion, 1);
    this.guardarCambios();

    return { cliente, posicion };
  }

  restaurarCliente(cliente: Cliente, posicion: number): void {
    this.clientes.splice(posicion, 0, cliente);
    this.guardarCambios();
  }

  agregarCliente(nombre: string, telefono: string): Cliente {
    const id = this.siguienteId++;

    const cliente: Cliente = {
      id,
      nombre,
      telefono,
      codigo: 'CLI-' + String(id).padStart(3, '0'),
      estado: 'Activo',
    };

    this.clientes.unshift(cliente);
    this.guardarCambios();

    return cliente;
  }

  cambiarEstadoCliente(id: number): void {
    const cliente = this.clientes.find(c => c.id === id);

    if (cliente) {
      cliente.estado = cliente.estado === 'Activo' ? 'Inactivo' : 'Activo';

      this.guardarCambios();
    }
  }

  registrarPago(codigo: string): void {
    const prestamo = this.prestamos.find(p => p.codigo === codigo);

    if (!prestamo || prestamo.estado === 'Pagado') {
      return;
    }

    prestamo.cuotasPagadas = Math.min(prestamo.cuotasPagadas + 1, prestamo.cuotasTotales);

    if (prestamo.estado === 'Atrasado') {
      prestamo.estado = 'Activo';
    }

    if (prestamo.cuotasPagadas === prestamo.cuotasTotales) {
      prestamo.estado = 'Pagado';
    }

    this.guardarCambios();
  }

  agregarPrestamo(cliente: string, capital: number, cuotasTotales: number): Prestamo {
  if (!cliente.trim()) {
    throw new Error('El nombre del cliente es obligatorio.');
  }

  if (!Number.isFinite(capital) || capital < 1) {
    throw new Error('El capital debe ser válido y positivo.');
  }

  if (!Number.isSafeInteger(cuotasTotales) || cuotasTotales < 1 || cuotasTotales > 120) {
    throw new Error('Ingrese entre 1 y 120 cuotas mensuales.');
  }

  const centavos = Math.round(capital * 100);

  if (!Number.isSafeInteger(centavos * (cuotasTotales + 1)) || cuotasTotales > centavos) {
    throw new Error('El capital o la cantidad de cuotas no es válido.');
  }

  const numero = this.prestamos.length + 1;

  const prestamo: Prestamo = {
    codigo: 'PRE-' + String(numero).padStart(3, '0'),
    cliente: cliente.trim(),
    capital: centavos / 100,
    intereses: 0,
    cuotasPagadas: 0,
    cuotasTotales,
    estado: 'Activo',
    modalidad: 'mensual',
  };

  prestamo.intereses = this.resumenPrestamo(prestamo).interesesPendientes;

  this.prestamos.unshift(prestamo);
  this.guardarCambios();

  return prestamo;
}

  prestamosDe(nombreCliente: string): Prestamo[] {
    return this.prestamos.filter(p => p.cliente === nombreCliente);
  }

  /**
   * AP4: enviar los datos pendientes al servidor.
   * Devuelve true si el servidor confirmó los datos.
   * @param forzar envía los datos aunque no haya cambios pendientes (sincronización manual).
   */
  async sincronizarPendientes(forzar = false): Promise<boolean> {
    await this.listo;

    if (this.sincronizando || (!this.pendientes && !forzar) || this.red.conectado() !== true) {
      return false;
    }

    this.sincronizando = true;
    this.enviando.set(true);
    this.cancelarReintento();

    try {
      await this.colaGuardado;

      if (this.errorAlmacenamiento) {
        return false;
      }

      const revisionEnviada = this.revision;
      const cambiosEnviados = this.cambiosPendientes();
      const estado = this.obtenerEstado();

      const respuesta = await fetch(this.servidor + '/sincronizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(estado),
        signal: AbortSignal.timeout(10000),
      });

      if (!respuesta.ok) {
        throw new Error('El servidor no confirmo los datos');
      }

      const resultado = await respuesta.json();

      if (resultado.sincronizado !== true) {
        throw new Error('Sincronizacion no confirmada');
      }

      this.ultimaSincronizacion.set(new Date(resultado.fecha));
      this.intentosFallidos.set(0);
      this.ultimoEnvioFallo.set(false);

      // Los cambios hechos mientras se enviaba siguen pendientes.
      const quedan = Math.max(this.cambiosPendientes() - cambiosEnviados, 0);
      if (revisionEnviada === this.revision) {
        this.pendientes = false;
        this.cambiosPendientes.set(0);
      } else {
        this.cambiosPendientes.set(Math.max(quedan, 1));
      }

      const confirmado = this.obtenerEstado();
      const guardado = this.colaGuardado.then(() => this.storage.guardar(this.clave, confirmado));

      this.colaGuardado = guardado.catch(error => {
        this.errorAlmacenamiento = true;
        console.error(error);
      });

      await guardado;

      console.log('Sincronizacion exitosa');

      if (this.pendientes) {
        this.programarEnvioDeCambios();
      }
      return true;
    } catch (error) {
      this.pendientes = this.pendientes || this.cambiosPendientes() > 0;
      this.ultimoEnvioFallo.set(true);
      this.intentosFallidos.update(n => n + 1);
      console.error('Sincronizacion pendiente:', error);
      this.programarReintento();
      return false;
    } finally {
      this.sincronizando = false;
      this.enviando.set(false);
    }
  }

  /**
   * AP4 (Rafael): sincronización pedida por el usuario
   * (pull-to-refresh o botón "Sincronizar ahora").
   */
  async sincronizarAhora(): Promise<ResultadoSincronizacion> {
    if (this.red.conectado() !== true) {
      return 'sin-conexion';
    }
    this.cancelarReintento();
    const ok = await this.sincronizarPendientes(true);
    return ok ? 'sincronizado' : 'error';
  }

  // ---- AP4 (Rafael): reintentos automáticos ----
  private programarReintento(): void {
    this.cancelarReintento();
    if (this.red.conectado() !== true || !this.pendientes) {
      return; // sin conexión se espera a que vuelva; sin cambios no hay nada que enviar
    }
    const indice = Math.min(this.intentosFallidos() - 1, ESPERAS_REINTENTO_MS.length - 1);
    const espera = ESPERAS_REINTENTO_MS[Math.max(indice, 0)];
    this.proximoReintento.set(new Date(Date.now() + espera));
    console.log(`Reintento ${this.intentosFallidos()} programado en ${espera / 1000} s`);
    this.temporizadorReintento = setTimeout(() => {
      this.temporizadorReintento = null;
      this.proximoReintento.set(null);
      void this.sincronizarPendientes();
    }, espera);
  }

  private cancelarReintento(): void {
    if (this.temporizadorReintento) {
      clearTimeout(this.temporizadorReintento);
      this.temporizadorReintento = null;
    }
    this.proximoReintento.set(null);
  }
}
