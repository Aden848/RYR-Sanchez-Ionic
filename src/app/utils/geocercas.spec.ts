import { describe, expect, it } from 'vitest';

import { calcularEstado, distanciaHaversine, evaluarGeocercas, formatearDistancia } from './geocercas';
import type { Geocerca } from './geocercas';

const santoDomingo = { latitud: 18.4861, longitud: -69.9312 };
const metrosAlNorte = (m: number) => ({ latitud: santoDomingo.latitud + m / 111195, longitud: santoDomingo.longitud });

describe('geocercas (Haversine y geofencing)', () => {
  it('calcula 0 m entre un punto y sí mismo', () => {
    expect(distanciaHaversine(santoDomingo, santoDomingo)).toBe(0);
  });

  it('calcula París → Londres en unos 343,6 km', () => {
    const d = distanciaHaversine({ latitud: 48.8566, longitud: 2.3522 }, { latitud: 51.5074, longitud: -0.1278 });
    expect(d).toBeGreaterThan(343_000);
    expect(d).toBeLessThan(344_100);
  });

  it('usa un margen para salir de la zona', () => {
    expect(calcularEstado(80, 100)).toBe('dentro');
    expect(calcularEstado(110, 100, 'dentro')).toBe('dentro');
    expect(calcularEstado(130, 100, 'dentro')).toBe('fuera');
  });

  it('genera eventos de entrada y salida sin repetirlos', () => {
    const zona: Geocerca = { id: 'z1', nombre: 'Cliente', radio: 100, creada: '', ...santoDomingo };

    let r = evaluarGeocercas([zona], metrosAlNorte(500), {});
    expect(r.eventos).toHaveLength(0);

    r = evaluarGeocercas([zona], metrosAlNorte(30), r.estados);
    expect(r.eventos.map((e) => e.tipo)).toEqual(['entrada']);

    r = evaluarGeocercas([zona], metrosAlNorte(40), r.estados);
    expect(r.eventos).toHaveLength(0);

    r = evaluarGeocercas([zona], metrosAlNorte(500), r.estados);
    expect(r.eventos.map((e) => e.tipo)).toEqual(['salida']);
  });

  it('formatea distancias', () => {
    expect(formatearDistancia(85.4)).toBe('85 m');
    expect(formatearDistancia(2430)).toBe('2,4 km');
  });
});
