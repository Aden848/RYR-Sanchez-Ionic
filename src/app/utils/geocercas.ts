// Unidad VI (Rafael Estevez): fórmula de Haversine y lógica de geofencing (geocercas).
//
// Este archivo no depende de Angular, Capacitor ni Leaflet: solo hace cálculos.
// Así se puede probar por separado (ver geocercas.spec.ts y pruebas/prueba-geocercas.mjs).

/** Radio medio de la Tierra en metros (valor usado habitualmente con Haversine). */
export const RADIO_TIERRA_METROS = 6_371_000;

/** Margen extra para salir de una zona, evita que el estado "salte" por el error del GPS. */
export const MARGEN_SALIDA_METROS = 15;

/** Radios que se pueden elegir al crear una zona. */
export const RADIOS_DISPONIBLES = [50, 100, 200, 500, 1000];

export interface Coordenada {
  latitud: number;
  longitud: number;
}

/** Zona circular (geocerca), por ejemplo la casa de un cliente o una ruta de cobro. */
export interface Geocerca extends Coordenada {
  id: string;
  nombre: string;
  /** Radio de la zona en metros. */
  radio: number;
  creada: string;
}

export type EstadoGeocerca = 'dentro' | 'fuera';

export interface EventoGeocerca {
  id: string;
  geocercaId: string;
  nombre: string;
  tipo: 'entrada' | 'salida';
  /** Distancia al centro en metros cuando ocurrió el evento. */
  distancia: number;
  fecha: string;
}

export interface ResultadoGeocerca {
  geocerca: Geocerca;
  distancia: number;
  estado: EstadoGeocerca;
}

const aRadianes = (grados: number) => (grados * Math.PI) / 180;

/**
 * Fórmula de Haversine: distancia en metros entre dos puntos de la Tierra
 * a partir de su latitud y longitud.
 *
 *   a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
 *   c = 2 · atan2(√a, √(1−a))
 *   d = R · c
 */
export function distanciaHaversine(a: Coordenada, b: Coordenada): number {
  const lat1 = aRadianes(a.latitud);
  const lat2 = aRadianes(b.latitud);
  const dLat = aRadianes(b.latitud - a.latitud);
  const dLon = aRadianes(b.longitud - a.longitud);

  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return RADIO_TIERRA_METROS * c;
}

/** Revisa que una coordenada tenga valores posibles. */
export function esCoordenadaValida(c: Partial<Coordenada> | null | undefined): c is Coordenada {
  return (
    !!c &&
    typeof c.latitud === 'number' &&
    typeof c.longitud === 'number' &&
    Number.isFinite(c.latitud) &&
    Number.isFinite(c.longitud) &&
    Math.abs(c.latitud) <= 90 &&
    Math.abs(c.longitud) <= 180
  );
}

/**
 * Decide si se está dentro o fuera de una zona.
 * Para entrar basta con estar a una distancia menor o igual al radio;
 * para salir hay que alejarse el radio más un margen (histéresis).
 */
export function calcularEstado(distancia: number, radio: number, estadoAnterior?: EstadoGeocerca): EstadoGeocerca {
  if (estadoAnterior === 'dentro') {
    return distancia > radio + MARGEN_SALIDA_METROS ? 'fuera' : 'dentro';
  }
  return distancia <= radio ? 'dentro' : 'fuera';
}

/**
 * Evalúa todas las zonas para una ubicación.
 * Devuelve el estado de cada zona y los eventos de entrada o salida
 * que ocurrieron respecto a los estados anteriores.
 *
 * La primera vez que se evalúa una zona (sin estado anterior) solo se avisa
 * si ya se está dentro, para no generar una "salida" falsa al abrir la app.
 */
export function evaluarGeocercas(
  zonas: Geocerca[],
  ubicacion: Coordenada,
  estadosAnteriores: Record<string, EstadoGeocerca>,
  fecha = new Date(),
): { resultados: ResultadoGeocerca[]; estados: Record<string, EstadoGeocerca>; eventos: EventoGeocerca[] } {
  const resultados: ResultadoGeocerca[] = [];
  const estados: Record<string, EstadoGeocerca> = {};
  const eventos: EventoGeocerca[] = [];

  for (const zona of zonas) {
    const distancia = distanciaHaversine(ubicacion, zona);
    const anterior = estadosAnteriores[zona.id];
    const estado = calcularEstado(distancia, zona.radio, anterior);

    resultados.push({ geocerca: zona, distancia, estado });
    estados[zona.id] = estado;

    const huboCambio = anterior ? anterior !== estado : estado === 'dentro';
    if (huboCambio) {
      eventos.push({
        id: `${fecha.getTime()}-${zona.id}`,
        geocercaId: zona.id,
        nombre: zona.nombre,
        tipo: estado === 'dentro' ? 'entrada' : 'salida',
        distancia: Math.round(distancia),
        fecha: fecha.toISOString(),
      });
    }
  }

  return { resultados, estados, eventos };
}

/** Distancia en texto corto: "85 m" o "2,4 km". */
export function formatearDistancia(metros: number): string {
  if (!Number.isFinite(metros)) return '—';
  if (metros < 1000) return `${Math.round(metros)} m`;
  return `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
}
