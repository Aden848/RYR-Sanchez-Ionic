# Unidad V · Interfaz y transferencia de datos

**Proyecto:** R Y R Sánchez · Equipo PAR
**Responsable:** Rafael Estevez (100084003)

## Qué se hizo

| Tarea | Dónde está |
|-------|-----------|
| Diseñar la pantalla de conectividad | `src/app/pages/conectividad/` (boceto: `docs/unidad5/boceto-conectividad.png`) |
| Integrar la pantalla al menú lateral | `src/app/app.component.ts` y `src/app/app.routes.ts` (opción **Conectividad**) |
| Envío y recepción de datos | `src/app/services/transferencia.service.ts` y `src/app/utils/protocolo-transferencia.ts` |
| Guardar el historial con Ionic Storage | `transferencia.service.ts` (clave `ryr_historial_transferencias`) |
| Mensajes de éxito y error | Avisos (toast) verdes y rojos en la pantalla de conectividad |
| Investigar NFC | `docs/unidad5/investigacion-nfc.md` |
| Boceto y evidencias | `docs/unidad5/boceto-conectividad.png` y la lista de capturas de abajo |

La búsqueda, conexión y desconexión usan el `BluetoothService` de Aden. En ese archivo solo se agregó una línea:
en el navegador se pide permiso para el servicio de transferencia (`optionalServices`), porque sin eso Chrome
no deja enviar ni recibir.

## Cómo funciona la transferencia

- Se usa el servicio **UART sobre BLE de Nordic** (el más común para mandar texto por Bluetooth):
  - Servicio: `6e400001-b5a3-f393-e0a9-e50e24dcca9e`
  - Envío (el teléfono escribe): `6e400002-b5a3-f393-e0a9-e50e24dcca9e`
  - Recepción (el dispositivo notifica): `6e400003-b5a3-f393-e0a9-e50e24dcca9e`
- Cada mensaje es un JSON en una línea que termina en `\n`, por ejemplo:
  `{"v":1,"tipo":"resumen","origen":"R Y R Sánchez","fecha":"…","datos":{…}}`
- BLE solo acepta unos **20 bytes por escritura**, así que el mensaje se divide en fragmentos y el receptor
  los vuelve a unir hasta encontrar el `\n`.
- Se puede enviar: **resumen de cartera**, **lista de clientes**, **lista de préstamos** o un **mensaje de texto**.
- Si otro dispositivo manda texto simple (por ejemplo desde nRF Connect), se recibe como "Mensaje de texto".
- Cada envío o recepción, correcto o con error, se guarda en el historial (últimos 50) y se mantiene al cerrar la app.
- **Probar sin dispositivo:** hace todo el proceso (crear el mensaje, dividirlo y volver a unirlo) dentro del teléfono.
  Sirve para revisar la pantalla sin tener un periférico BLE. En el historial sale con la etiqueta **Prueba**.

## Prueba automática del formato

```bash
npm run test:transferencia
```

Comprueba que los mensajes se dividen en fragmentos de 20 bytes y se vuelven a unir sin cambios (con tildes y "ñ"),
que un mensaje incompleto espera al resto, que dos mensajes seguidos se separan bien y que los datos dañados
se marcan como error. Resultado: **13 de 13 verificaciones correctas** (`pruebas/resultado-prueba-transferencia.log`).

## Cómo probar con un dispositivo real

1. En otro teléfono, instalar **nRF Connect** (Nordic) y crear un servidor GATT con el servicio **UART**
   (o usar un ESP32 con el ejemplo "BLE UART").
2. En la app: **Conectividad → Buscar dispositivos → Conectar**.
3. **Enviar datos:** en nRF Connect aparece el JSON en la característica de envío.
4. **Recibir datos:** tocar "Recibir datos" y mandar un texto desde nRF Connect por la característica de notificación.
   Debe aparecer el aviso verde y el registro en el historial.

## Evidencias (capturas que hay que tomar)

1. Menú lateral con la opción **Conectividad**.
2. Pantalla de conectividad sin dispositivo conectado.
3. Lista de dispositivos encontrados (o el selector de Bluetooth de Chrome).
4. Dispositivo conectado (borde verde).
5. Aviso verde de envío correcto.
6. Aviso rojo de error (por ejemplo, enviar a un dispositivo sin el servicio UART).
7. Último dato recibido.
8. Historial con registros de éxito, error y prueba.
9. Historial después de cerrar y volver a abrir la app (demuestra Ionic Storage).
10. Terminal con `npm run test:transferencia` (13 de 13).
