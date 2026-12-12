# Unidad VI - Servicio de Geolocalización

## Proyecto R Y R Sánchez
Equipo PAR  
Responsable: Pedro

## Dependencia instalada

`@capacitor/geolocation@^8.2.6` (instalado `8.2.6`, compatible con Capacitor 8).

## Ubicación del servicio y pruebas

- Servicio: `src/app/services/geolocalizacion.service.ts`
- Pruebas unitarias: `src/app/services/geolocalizacion.service.spec.ts`

## Interfaces y tipos exportados

- `UbicacionActual`: `{ latitud: number; longitud: number; precision: number; timestamp: number }`
- `EstadoPermisoUbicacion`: `'concedido' | 'denegado' | 'pendiente' | 'desconocido'`
- `OpcionesGeolocalizacion`: `{ enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number }`

## Señales disponibles

- `ubicacion()`: última posición registrada (`UbicacionActual | null`).
- `rastreando()`: indica si hay una sesión de rastreo continuo activa (`boolean`).
- `permiso()`: estado actual del permiso de ubicación (`EstadoPermisoUbicacion`).
- `error()`: último mensaje descriptivo de error GPS o `null`.

## Métodos disponibles

- `verificarPermisos()`: consulta el estado actual de los permisos en Android/iOS (`Geolocation.checkPermissions()`) o en navegador (`navigator.permissions`).
- `solicitarPermisos()`: solicita permisos en plataforma nativa (`Geolocation.requestPermissions()`) o valida disponibilidad en web.
- `obtenerUbicacionActual(opciones?)`: obtiene una lectura puntual (`latitud`, `longitud`, `precision`, `timestamp`) mediante `Geolocation.getCurrentPosition()`.
- `iniciarRastreo(opciones?)`: inicia el rastreo continuo mediante `Geolocation.watchPosition()`, actualizando `ubicacion()` en cada cambio sin duplicar observadores.
- `detenerRastreo()`: detiene el rastreo activo llamando a `Geolocation.clearWatch({ id })` y actualiza `rastreando()` a `false`. También se invoca automáticamente en `ngOnDestroy()`.

## Manejo de permisos y errores de GPS

- **Permiso denegado (código `1` / `denied` / `permission`)**: actualiza `permiso()` a `'denegado'` y registra un mensaje claro en `error()`.
- **Ubicación no disponible / GPS desactivado (código `2` / `unavailable` / `disabled`)**: informa en `error()` que el GPS no está disponible o está desactivado.
- **Tiempo de espera agotado (código `3` / `timeout`)**: informa en `error()` que se agotó el tiempo de espera.
- **Navegador sin soporte**: si `navigator.geolocation` no existe en entorno web, marca `permiso()` como `'denegado'` y registra el error correspondiente.

## Configuración Android

En `android/app/src/main/AndroidManifest.xml` se configuraron los permisos requeridos y se sincronizó con `npx cap sync android`:

- `android.permission.ACCESS_COARSE_LOCATION`
- `android.permission.ACCESS_FINE_LOCATION`
- `android.hardware.location.gps` (`android:required="false"`)

## Integración con la interfaz

```ts
import { inject } from '@angular/core';
import { GeolocalizacionService } from '../services/geolocalizacion.service';

export class MiPaginaPage {
  readonly geo = inject(GeolocalizacionService);

  async consultar(): Promise<void> {
    await this.geo.obtenerUbicacionActual();
  }

  async alternarRastreo(): Promise<void> {
    if (this.geo.rastreando()) {
      await this.geo.detenerRastreo();
    } else {
      await this.geo.iniciarRastreo();
    }
  }
}
```

## Resultados de validación

- Instalación de `@capacitor/geolocation@^8.2.6` y sincronización Android (`npx cap sync android`) completadas sin errores.
- ESLint (`--max-warnings 0`) y Prettier sobre `geolocalizacion.service.ts` y `geolocalizacion.service.spec.ts` aprobados sin errores ni advertencias.
- Compilación Angular (`npm run build`) completada correctamente.
- 6 pruebas unitarias de `GeolocalizacionService` aprobadas en Vitest (`src/app/services/geolocalizacion.service.spec.ts`).
