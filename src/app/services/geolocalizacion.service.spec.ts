import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import type { Position, WatchPositionCallback } from '@capacitor/geolocation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GeolocalizacionService } from './geolocalizacion.service';

const geolocationMock = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  getCurrentPosition: vi.fn(),
  watchPosition: vi.fn(),
  clearWatch: vi.fn(),
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: geolocationMock,
}));

const crearPosicionMock = (
  latitude: number,
  longitude: number,
  accuracy: number,
  timestamp = 1700000000000,
): Position => ({
  timestamp,
  coords: {
    latitude,
    longitude,
    accuracy,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    magneticHeading: null,
    trueHeading: null,
    headingAccuracy: null,
    course: null,
  },
});

describe('GeolocalizacionService', () => {
  let service: GeolocalizacionService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({});
    service = TestBed.inject(GeolocalizacionService);
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('debe crearse con el estado inicial esperado en sus señales', () => {
    expect(service).toBeTruthy();
    expect(service.ubicacion()).toBeNull();
    expect(service.rastreando()).toBe(false);
    expect(service.permiso()).toBe('desconocido');
    expect(service.error()).toBeNull();
  });

  it('debe obtener la ubicación actual con latitud, longitud y precisión', async () => {
    geolocationMock.checkPermissions.mockResolvedValue({
      location: 'granted',
      coarseLocation: 'granted',
    });
    geolocationMock.getCurrentPosition.mockResolvedValue(crearPosicionMock(18.4861, -69.9312, 12.5, 1700000000123));

    const resultado = await service.obtenerUbicacionActual();

    expect(geolocationMock.getCurrentPosition).toHaveBeenCalledOnce();
    expect(resultado).toEqual({
      latitud: 18.4861,
      longitud: -69.9312,
      precision: 12.5,
      timestamp: 1700000000123,
    });
    expect(service.ubicacion()).toEqual(resultado);
    expect(service.permiso()).toBe('concedido');
    expect(service.error()).toBeNull();
  });

  it('no debe consultar el GPS si el usuario deniega los permisos en plataforma nativa', async () => {
    geolocationMock.checkPermissions.mockResolvedValue({
      location: 'prompt',
      coarseLocation: 'prompt',
    });
    geolocationMock.requestPermissions.mockResolvedValue({
      location: 'denied',
      coarseLocation: 'denied',
    });

    const resultado = await service.obtenerUbicacionActual();

    expect(resultado).toBeNull();
    expect(geolocationMock.getCurrentPosition).not.toHaveBeenCalled();
    expect(service.permiso()).toBe('denegado');
    expect(service.error()).toContain('denegado');
  });

  it('debe iniciar el rastreo continuo con watchPosition() y evitar observadores duplicados', async () => {
    geolocationMock.checkPermissions.mockResolvedValue({
      location: 'granted',
      coarseLocation: 'granted',
    });

    let callbackGuardado: WatchPositionCallback | undefined;
    geolocationMock.watchPosition.mockImplementation(async (_options: unknown, callback: WatchPositionCallback) => {
      callbackGuardado = callback;
      return 'watch-1';
    });

    const iniciado = await service.iniciarRastreo();
    const segundoIntento = await service.iniciarRastreo();

    expect(iniciado).toBe(true);
    expect(segundoIntento).toBe(true);
    expect(geolocationMock.watchPosition).toHaveBeenCalledOnce();
    expect(service.rastreando()).toBe(true);

    callbackGuardado?.(crearPosicionMock(18.49, -69.94, 8, 1700000001000));
    expect(service.ubicacion()).toEqual({
      latitud: 18.49,
      longitud: -69.94,
      precision: 8,
      timestamp: 1700000001000,
    });

    callbackGuardado?.(crearPosicionMock(18.491, -69.941, 6, 1700000002000));
    expect(service.ubicacion()).toEqual({
      latitud: 18.491,
      longitud: -69.941,
      precision: 6,
      timestamp: 1700000002000,
    });
  });

  it('debe detener el rastreo continuo llamando a clearWatch()', async () => {
    geolocationMock.checkPermissions.mockResolvedValue({
      location: 'granted',
      coarseLocation: 'granted',
    });
    geolocationMock.watchPosition.mockResolvedValue('watch-99');
    geolocationMock.clearWatch.mockResolvedValue(undefined);

    await service.iniciarRastreo();
    expect(service.rastreando()).toBe(true);

    await service.detenerRastreo();

    expect(geolocationMock.clearWatch).toHaveBeenCalledWith({ id: 'watch-99' });
    expect(service.rastreando()).toBe(false);
  });

  it('debe traducir errores de GPS (código 1, 2 y 3) en consultas y en watchPosition()', async () => {
    geolocationMock.checkPermissions.mockResolvedValue({
      location: 'granted',
      coarseLocation: 'granted',
    });

    // Código 2: GPS desactivado / no disponible
    geolocationMock.getCurrentPosition.mockRejectedValueOnce({
      code: 2,
      message: 'Position unavailable',
    });
    await service.obtenerUbicacionActual();
    expect(service.error()).toContain('Ubicación no disponible');

    // Código 3: Timeout
    geolocationMock.getCurrentPosition.mockRejectedValueOnce({
      code: 3,
      message: 'Timeout expired',
    });
    await service.obtenerUbicacionActual();
    expect(service.error()).toContain('Tiempo de espera agotado');

    // Código 1 en callback de watchPosition(): permiso denegado
    let callbackGuardado: WatchPositionCallback | undefined;
    geolocationMock.watchPosition.mockImplementation(async (_options: unknown, callback: WatchPositionCallback) => {
      callbackGuardado = callback;
      return 'watch-err';
    });

    await service.iniciarRastreo();
    callbackGuardado?.(null, { code: 1, message: 'User denied Geolocation' });

    expect(service.permiso()).toBe('denegado');
    expect(service.error()).toContain('Permiso de ubicación denegado');
  });
});
