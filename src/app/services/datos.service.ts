import { Injectable, inject, effect } from '@angular/core';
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
}

interface DatosLocales {
  clientes: Cliente[];
  prestamos: Prestamo[];
  siguienteId: number;
  pendientes: boolean;
}

@Injectable({ providedIn: 'root' })
export class DatosService {

  private readonly storage = inject(StorageService);
  private readonly red = inject(NetworkService);
  private readonly servidor = 'http://127.0.0.1:3002';

private sincronizando = false;
private revision = 0;

ultimaSincronizacion: Date | null = null;
private readonly clave = 'ryr_datos_locales';
  private siguienteId = 7;
  private colaGuardado = Promise.resolve();

  pendientes = false;
  errorAlmacenamiento = false;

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
    if (this.red.conectado() === true) {
      void this.listo
        .then(() => this.sincronizarPendientes())
        .catch(error => console.error(error));
    }
  });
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
    };
  }

  // Guardar los cambios en orden y sin depender de Internet.
  private guardarCambios(): void {
  this.revision++; 
 this.pendientes = true;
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
  }

  get clientesActivos(): number {
    return this.clientes.filter(c => c.estado === 'Activo').length;
  }

  get prestamosActivos(): number {
    return this.prestamos.filter(p => p.estado !== 'Pagado').length;
  }

  get capitalPendiente(): number {
    return this.prestamos
      .filter(p => p.estado !== 'Pagado')
      .reduce((total, p) => total + p.capital, 0);
  }

  get interesesPendientes(): number {
    return this.prestamos
      .filter(p => p.estado !== 'Pagado')
      .reduce((total, p) => total + p.intereses, 0);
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
      cliente.estado = cliente.estado === 'Activo'
        ? 'Inactivo'
        : 'Activo';

      this.guardarCambios();
    }
  }

  registrarPago(codigo: string): void {
    const prestamo = this.prestamos.find(p => p.codigo === codigo);

    if (!prestamo || prestamo.estado === 'Pagado') {
      return;
    }

    prestamo.cuotasPagadas = Math.min(
      prestamo.cuotasPagadas + 1,
      prestamo.cuotasTotales
    );

    if (prestamo.estado === 'Atrasado') {
      prestamo.estado = 'Activo';
    }

    if (prestamo.cuotasPagadas === prestamo.cuotasTotales) {
      prestamo.estado = 'Pagado';
    }

    this.guardarCambios();
  }

  agregarPrestamo(
    cliente: string,
    capital: number,
    cuotasTotales: number
  ): Prestamo {

    const numero = this.prestamos.length + 1;

    const prestamo: Prestamo = {
      codigo: 'PRE-' + String(numero).padStart(3, '0'),
      cliente,
      capital,
      intereses: Math.round(capital * 0.2),
      cuotasPagadas: 0,
      cuotasTotales,
      estado: 'Activo',
    };

    this.prestamos.unshift(prestamo);
    this.guardarCambios();

    return prestamo;
  }

  prestamosDe(nombreCliente: string): Prestamo[] {
    return this.prestamos.filter(p => p.cliente === nombreCliente);
  }
// AP4: enviar los datos pendientes al servidor.
async sincronizarPendientes(): Promise<void> {

  await this.listo;

  if (
    this.sincronizando ||
    !this.pendientes ||
    this.red.conectado() !== true
  ) {
    return;
  }

  this.sincronizando = true;

  try {
    await this.colaGuardado;

    if (this.errorAlmacenamiento) {
      return;
    }

    const revisionEnviada = this.revision;
    const estado = this.obtenerEstado();

    const respuesta = await fetch(
      this.servidor + '/sincronizar',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(estado),
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!respuesta.ok) {
      throw new Error('El servidor no confirmo los datos');
    }

    const resultado = await respuesta.json();

    if (resultado.sincronizado !== true) {
      throw new Error('Sincronizacion no confirmada');
    }

    this.ultimaSincronizacion = new Date(resultado.fecha);

    if (revisionEnviada === this.revision) {
      const confirmado = {
        ...this.obtenerEstado(),
        pendientes: false
      };

      const guardado = this.colaGuardado.then(() =>
        this.storage.guardar(this.clave, confirmado)
      );

      this.colaGuardado = guardado.catch(error => {
        this.errorAlmacenamiento = true;
        console.error(error);
      });

      await guardado;

      if (revisionEnviada === this.revision) {
        this.pendientes = false;
      }
    }

    console.log('Sincronizacion exitosa');

  } catch (error) {
    this.pendientes = true;
    console.error('Sincronizacion pendiente:', error);
  } finally {
    this.sincronizando = false;
  }
}
  // Se conserva la simulación de AP3 temporalmente.
  sincronizar(): Promise<Date> {
    return new Promise(resolve =>
      setTimeout(() => resolve(new Date()), 1200)
    );
  }
}