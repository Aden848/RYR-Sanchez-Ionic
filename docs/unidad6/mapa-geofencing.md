# Unidad VI · Mapa interactivo y geofencing

**Proyecto:** R Y R Sánchez · Equipo PAR
**Responsable:** Rafael Estevez (100084003)
**Rama:** `unidad6/mapa-geofencing`

## Qué se hizo

| Tarea | Dónde está |
|-------|-----------|
| Instalar y configurar Leaflet.js | `package.json` (`leaflet` 1.9.4 y `@types/leaflet`), `angular.json` (CSS de Leaflet y `allowedCommonJsDependencies`) |
| Integrar el mapa de OpenStreetMap | `src/app/pages/localizacion/localizacion.page.ts` (capa `tile.openstreetmap.org` con su atribución) |
| Marcador de ubicación actual | Mismo archivo: punto azul con círculo de precisión; usa el `GeolocalizacionService` de Pedro |
| Pantalla de localización | `src/app/pages/localizacion/` (mapa, datos de ubicación, zonas y eventos) |
| Integración con el menú lateral | `src/app/app.component.ts` y `src/app/app.routes.ts` (opción **Localización**) |
| Fórmula de Haversine | `src/app/utils/geocercas.ts` → `distanciaHaversine()` |
| Geofencing | `src/app/utils/geocercas.ts` → `evaluarGeocercas()` y `src/app/services/geocercas.service.ts` |
| Pruebas | `pruebas/prueba-geocercas.mjs` (17/17) y `src/app/utils/geocercas.spec.ts` |

## Fórmula de Haversine

Calcula la distancia sobre la superficie de la Tierra entre dos puntos (latitud y longitud):

```
a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
c = 2 · atan2(√a, √(1−a))
d = R · c        (R = 6 371 000 m)
```

φ es la latitud y λ la longitud, en radianes. Se comprobó con distancias conocidas:
1 grado de latitud ≈ 111,2 km y París → Londres ≈ 343,6 km.

## Cómo funciona el geofencing

1. El usuario crea **zonas circulares** (nombre + radio en metros), en su ubicación o tocando el mapa.
   Ejemplo: "Casa de Juan Pérez", 100 m.
2. Cada vez que cambia la ubicación (botón **Seguir**, que usa `watchPosition` del servicio de Pedro),
   se calcula con Haversine la distancia a cada zona.
3. **Dentro** si la distancia ≤ radio. Para pasar a **Fuera** hay que alejarse el radio + 15 m.
   Ese margen evita que el estado cambie a cada rato por el error normal del GPS.
4. Al entrar o salir se muestra un aviso, el teléfono vibra y el evento queda en **Entradas y salidas**.
5. Las zonas y los eventos (últimos 30) se guardan con Ionic Storage.
6. Al abrir la app lejos de una zona no se registra una "salida" falsa.
7. El seguimiento sigue activo aunque cambies de pantalla, hasta que toques **Detener**.

**Modo prueba:** permite tocar el mapa para mover la posición (punto dorado) y comprobar las entradas
y salidas sin caminar. Las posiciones de prueba se marcan como "Posición de prueba".

## Uso en el negocio

El prestamista guarda como zona la casa de cada cliente. Cuando llega a cobrar, la app registra la
**entrada**, y al irse, la **salida**. Así queda constancia de las visitas de cobro.

## Cómo probar

```bash
npm run test:geocercas     # Haversine y geofencing: 17 de 17
npm start                  # abrir http://localhost:4200 → ☰ → Localización
```

En el navegador, la primera vez hay que **permitir la ubicación**. En Android se prueba igual que
la parte de Pedro (`npx cap sync android` y Run en Android Studio, con el GPS encendido).

## Evidencias (capturas que hay que tomar)

1. Menú lateral con la opción **Localización**.
2. Mapa de OpenStreetMap con el marcador de ubicación actual y el círculo de precisión.
3. Creación de una zona (ventana "Nueva zona").
4. Zona en el mapa y en la lista con su distancia (Haversine).
5. Aviso "Entraste a …" con la zona en verde (**Dentro**).
6. Aviso "Saliste de …" con la zona en azul (**Fuera**).
7. Lista de **Entradas y salidas**.
8. Error de GPS o de permiso denegado (aviso rojo).
9. Terminal con `npm run test:geocercas` (17 de 17).
