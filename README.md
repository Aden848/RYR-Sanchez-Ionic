# R Y R Sánchez — Sistema de Gestión de Préstamos

App móvil con **Ionic 9 + Angular 22 + Capacitor 8** (proyecto integrador, Programación de Dispositivos Móviles).

## Cómo ejecutarla

### En el navegador
```bash
npm install
npm start                # o: ionic serve
```

### Servidor local de sincronización (AP4)
En una segunda terminal, enciende el servidor local (puerto `3002`) para probar la sincronización:
```bash
npm run servidor
```
> En el emulador de Android la app apunta automáticamente a `http://10.0.2.2:3002`. En navegador usa `http://localhost:3002` (también se puede sobrescribir guardando una URL en `localStorage` con la clave `ryr_servidor`).

### En Android (emulador o celular)
```bash
npm run build            # o: ionic build
npx cap add android      # solo la primera vez
npx cap sync android
npx cap open android     # abre Android Studio → botón Run ▶
```
> **Nota para el emulador con servidor HTTP local:** la primera vez que generes la carpeta `android/`, agrega `android:usesCleartextTraffic="true"` dentro de `<application>` en `android/app/src/main/AndroidManifest.xml` y ejecuta `npx cap sync android`.

## Pantallas
| Ruta | Pantalla |
|------|----------|
| `/home` | Inicio de sesión (cualquier usuario y contraseña, es demostración) |
| `/dashboard` | Panel principal + estado y control de sincronización |
| `/clientes` | Clientes |
| `/prestamos` | Préstamos + pagaré con zoom |
| `/configuracion` | Configuración |

## Semana 3 (AP3): interfaces táctiles y gestos
- **Menú lateral** `ion-menu` con `ion-split-pane` (fijo en tablet) → `src/app/app.component.*`
- **Gestos:** swipe para eliminar, pull-to-refresh, pinch/zoom y long-press → `src/app/gestures/` y las páginas en `src/app/pages/`
- Los entregables de la tarea están en la carpeta [`AP3/`](AP3/), con la documentación de cada parte y el guion del video.

## Semana 4 (AP4): conectividad offline, indicadores y sincronización
- **Detección de red** (`@capacitor/network` + Angular Signals) → `src/app/services/network.service.ts`
- **Almacenamiento local offline-first** (`@ionic/storage-angular`) → `src/app/services/storage.service.ts` y `src/app/services/datos.service.ts`
- **Indicadores y avisos:** barra de conexión (`En línea` / `Sin conexión`, cambios pendientes, cuenta regresiva de reintento y *toasts*) → `src/app/components/estado-conexion/`
- **Sincronización automática y manual:** envío automático al reconectar, agrupamiento de cambios (`1.5 s`), reintentos con espera creciente (`5 / 10 / 20 / 40 / 60 s`), botón *Sincronizar ahora* y *pull-to-refresh* en Dashboard, Clientes y Préstamos.
- **Servidor local:** [`servidor-ap4/server.cjs`](servidor-ap4/server.cjs) (`GET /estado`, `POST /sincronizar` con guardado atómico).
- **Prueba automatizada de sincronización:** carpeta [`pruebas-ap4/`](pruebas-ap4/).

## Pruebas y verificación
```bash
npm run test:sincronizacion   # prueba automática offline/online contra el servidor real
npm test                      # pruebas unitarias (Vitest) + E2E (Playwright)
npm run lint                  # ESLint + Prettier + typecheck E2E
```
