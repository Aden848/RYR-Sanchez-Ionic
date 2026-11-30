# AP4 · Prueba de sincronización automática (Rafael Estevez)

La prueba usa el `DatosService` **real** de la app y el **servidor real** (`servidor-ap4/server.cjs`).
Solo se simulan el estado de la red (en línea / sin conexión) y el almacenamiento del teléfono.

## Cómo ejecutarla

```bash
npm install
npm run test:sincronizacion
```

Tarda unos 25 segundos. El servidor de la prueba usa el puerto **3099** y su propio archivo, así que no toca
el servidor normal (puerto 3002) ni sus datos. El resultado se guarda en `pruebas-ap4/resultado-prueba.log`.

## Qué se comprueba

| # | Situación | Resultado esperado |
|---|-----------|--------------------|
| 1 | Se registran 2 clientes y 1 pago **sin conexión** | Quedan 3 cambios pendientes, guardados en el teléfono; no se intenta enviar nada |
| 2 | Se cierra y se vuelve a abrir la app sin conexión | Se recuperan los datos y los 3 cambios pendientes |
| 3 | **Vuelve la conexión** (nadie toca nada) | La app envía sola los datos; el servidor recibe los 8 clientes y el pago; se guarda la hora de la última sincronización |
| 4 | Se hace un cambio **en línea** | Se envía solo en ~1,5 s |
| 5 | **El servidor se cae** | La app marca "error" y reintenta sola (5 s, 10 s, 20 s, 40 s y luego cada 60 s); al volver el servidor, sincroniza y el contador de fallos vuelve a 0 |
| 6 | Se pierde la conexión con un reintento pendiente | Se cancela el reintento; al reconectar se envía el cambio pendiente |

Última ejecución: **23 de 23 verificaciones correctas** (ver `resultado-prueba.log`).

## Prueba manual en la app (para el video)

1. Terminal 1: `npm run servidor` (servidor de sincronización, puerto 3002).
2. Terminal 2: `npm start` y abrir `http://localhost:4200`.
3. En Chrome: **F12 → Network → No throttling → Offline**. La barra de arriba cambia a naranja
   **"Sin conexión · Modo offline"** y aparece el aviso de funcionamiento sin conexión.
4. Registrar un cliente y un pago. La barra muestra **"2 cambios guardados en el teléfono"**.
5. Volver a **No throttling (en línea)**. Aparece **"Conexión restablecida. Enviando 2 cambios…"**, luego
   **"Sincronización completa"**, y la terminal del servidor muestra `Sincronizacion exitosa`.
6. Para ver los reintentos: detener el servidor (Ctrl + C) y hacer un cambio. La barra se pone amarilla con
   **"Servidor no disponible · reintento en N s"**. Al volver a iniciar el servidor, se sincroniza solo.
