// Unidad VI (Rafael Estevez): geofencing (geocercas).
//
// Usa la ubicación del GeolocalizacionService de Pedro y avisa cuando se entra o se sale
// de una zona (por ejemplo, la casa de un cliente). Las zonas y los eventos se guardan
// con Ionic Storage para que no se pierdan al cerrar la app.
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Haptics } from '@capacitor/haptics';

import { GeolocalizacionService } from './geolocalizacion.service';
import { StorageService } from './storage.service';
import {
  Coordenada,
  EstadoGeocerca,
  EventoGeocerca,
  Geocerca,
  ResultadoGeocerca,
  distanciaHaversine,
  esCoordenadaValida,
  evaluarGeocercas,
  formatearDistancia,
} from '../utils/geocercas';

export interface PosicionMapa extends Coordenada {
  /** Precisión del GPS en metros (null en el modo prueba). */
  precision: number | null;
  /** true cuando la posición la puso el usuario tocando el mapa (modo prueba). */
  simulada: boolean;
}

const CLAVE_ZONAS = 'ryr_geocercas';
const CLAVE_EVENTOS = 'ryr_eventos_geocercas';
const MAXIMO_EVENTOS = 30;
const MAXIMO_ZONAS = 20;

@Injectable({ providedIn: 'root' })
export class GeocercasService {
  private readonly geo = inject(GeolocalizacionService);
  private readonly storage = inject(StorageService);

  readonly zonas = signal<Geocerca[]>([]);
  readonly eventos = signal<EventoGeocerca[]>([]);
  readonly estados = signal<Record<string, EstadoGeocerca>>({});

  /** Posición puesta a mano tocando el mapa (para probar sin moverse). */
  readonly posicionSimulada = signal<Coordenada | null>(null);

  /** Aviso para la pantalla cuando ocurre una entrada o una salida. */
  readonly aviso = signal<{ evento: EventoGeocerca; id: number } | null>(null);

  readonly cargado = signal(false);

  /** Posición que se usa en el mapa y en el geofencing. */
  readonly posicion = computed<PosicionMapa | null>(() => {
    const simulada = this.posicionSimulada();
    if (simulada) {
      return { ...simulada, precision: null, simulada: true };
    }

    const real = this.geo.ubicacion();
    if (!real || !esCoordenadaValida(real)) return null;
    return { latitud: real.latitud, longitud: real.longitud, precision: real.precision, simulada: false };
  });

  /** Distancia y estado de cada zona respecto a la posición actual. */
  readonly resultados = computed<ResultadoGeocerca[]>(() => {
    const posicion = this.posicion();
    const estados = this.estados();

    return this.zonas()
      .map((zona) => ({
        geocerca: zona,
        distancia: posicion ? distanciaHaversine(posicion, zona) : Number.NaN,
        estado: estados[zona.id] ?? ('fuera' as EstadoGeocerca),
      }))
      .sort((a, b) => (Number.isNaN(a.distancia) ? 1 : Number.isNaN(b.distancia) ? -1 : a.distancia - b.distancia));
  });

  readonly zonasDentro = computed(() => this.resultados().filter((r) => r.estado === 'dentro').length);

  readonly listo: Promise<void>;

  private contadorAvisos = 0;
  private colaGuardado = Promise.resolve();

  constructor() {
    this.listo = this.cargar();

    // Cada vez que cambia la posición o las zonas, se revisa si se entró o salió de alguna.
    effect(() => {
      const posicion = this.posicion();
      const zonas = this.zonas();
      if (!this.cargado() || !posicion) return;

      untracked(() => this.evaluar(zonas, posicion));
    });
  }

  // ------------------------------------------------------------------ zonas

  agregarZona(nombre: string, radio: number, centro: Coordenada): { ok: boolean; mensaje: string } {
    const limpio = nombre.trim();

    if (!limpio) {
      return { ok: false, mensaje: 'Escribe un nombre para la zona' };
    }
    if (!Number.isFinite(radio) || radio < 10 || radio > 5000) {
      return { ok: false, mensaje: 'El radio debe estar entre 10 y 5000 metros' };
    }
    if (!esCoordenadaValida(centro)) {
      return { ok: false, mensaje: 'La ubicación de la zona no es válida' };
    }
    if (this.zonas().length >= MAXIMO_ZONAS) {
      return { ok: false, mensaje: `Solo se pueden guardar ${MAXIMO_ZONAS} zonas` };
    }

    const zona: Geocerca = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nombre: limpio.slice(0, 40),
      radio: Math.round(radio),
      latitud: centro.latitud,
      longitud: centro.longitud,
      creada: new Date().toISOString(),
    };

    this.zonas.update((lista) => [...lista, zona]);
    this.guardar(CLAVE_ZONAS, this.zonas());
    return { ok: true, mensaje: `Zona "${zona.nombre}" creada (${formatearDistancia(zona.radio)} de radio)` };
  }

  eliminarZona(id: string): void {
    this.zonas.update((lista) => lista.filter((z) => z.id !== id));
    this.estados.update((estados) => {
      const copia = { ...estados };
      delete copia[id];
      return copia;
    });
    this.guardar(CLAVE_ZONAS, this.zonas());
  }

  borrarEventos(): void {
    this.eventos.set([]);
    this.guardar(CLAVE_EVENTOS, []);
  }

  // -------------------------------------------------------------- modo prueba

  simularPosicion(coordenada: Coordenada | null): void {
    this.posicionSimulada.set(coordenada && esCoordenadaValida(coordenada) ? coordenada : null);
  }

  // ------------------------------------------------------------------ interno

  private evaluar(zonas: Geocerca[], posicion: Coordenada): void {
    const { estados, eventos } = evaluarGeocercas(zonas, posicion, this.estados());
    this.estados.set(estados);

    if (eventos.length === 0) return;

    this.eventos.update((lista) => [...eventos.reverse(), ...lista].slice(0, MAXIMO_EVENTOS));
    this.guardar(CLAVE_EVENTOS, this.eventos());

    for (const evento of eventos) {
      this.aviso.set({ evento, id: ++this.contadorAvisos });
    }
    void this.vibrar();
  }

  private async vibrar(): Promise<void> {
    try {
      await Haptics.vibrate({ duration: 300 });
    } catch {
      // En la PC no hay vibración; no es un error.
    }
  }

  private async cargar(): Promise<void> {
    try {
      const [zonas, eventos] = await Promise.all([
        this.storage.obtener<Geocerca[]>(CLAVE_ZONAS),
        this.storage.obtener<EventoGeocerca[]>(CLAVE_EVENTOS),
      ]);
      this.zonas.set(Array.isArray(zonas) ? zonas.filter((z) => esCoordenadaValida(z)) : []);
      this.eventos.set(Array.isArray(eventos) ? eventos : []);
    } catch {
      this.zonas.set([]);
      this.eventos.set([]);
    } finally {
      this.cargado.set(true);
    }
  }

  private guardar(clave: string, valor: unknown): void {
    // Se guarda en orden para que un guardado viejo no pise uno nuevo.
    this.colaGuardado = this.colaGuardado.then(() => this.storage.guardar(clave, valor)).catch(() => undefined);
  }
}
