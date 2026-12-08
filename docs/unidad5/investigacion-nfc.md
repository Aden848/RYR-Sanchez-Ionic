# Unidad V · Investigación: NFC (Near Field Communication)

**Proyecto:** R Y R Sánchez · Equipo PAR
**Responsable:** Rafael Estevez (100084003)

## ¿Qué es NFC?

NFC es una tecnología inalámbrica de **muy corto alcance** (unos 4 cm en la práctica, máximo cerca de 10 cm)
que trabaja en la frecuencia de **13,56 MHz**. Sirve para intercambiar pequeñas cantidades de datos al acercar
el teléfono a otro dispositivo, a una tarjeta o a una etiqueta (tag).

Tiene tres modos de funcionamiento:

| Modo | Qué hace | Ejemplo |
|------|----------|---------|
| Lectura / escritura | El teléfono lee o escribe una etiqueta NFC | Leer una tarjeta con el código del cliente |
| Emulación de tarjeta (HCE) | El teléfono se comporta como una tarjeta | Pagar con el teléfono (Google Pay, Apple Pay) |
| Punto a punto (P2P) | Dos teléfonos intercambian datos | El antiguo Android Beam (ya retirado por Google) |

La velocidad es baja: **106, 212 o 424 kbps**. Los datos normalmente se guardan en formato **NDEF**
(NFC Data Exchange Format), que admite texto, enlaces (URL) y otros registros.

## Ventajas

- **Muy rápido de usar:** basta con acercar el teléfono; no hay que buscar ni emparejar dispositivos como en Bluetooth.
- **Más seguro por la distancia:** como funciona a pocos centímetros, es difícil que alguien intercepte los datos desde lejos.
- **Bajo consumo:** las etiquetas pasivas no tienen batería; toman la energía del campo del teléfono.
- **Etiquetas baratas:** se pueden pegar en tarjetas, carnets o recibos.
- **Ideal para pagos sin contacto**, por eso lo usan los bancos y las billeteras digitales.

## Desventajas

- **Alcance muy corto:** solo sirve si los dos dispositivos están casi tocándose.
- **Poca velocidad y poca capacidad:** no sirve para enviar listas grandes; las etiquetas comunes guardan desde
  menos de 200 bytes hasta unos pocos kilobytes.
- **No todos los teléfonos tienen NFC**, sobre todo los modelos económicos.
- **Comunicación de una sola acción:** no mantiene una conexión abierta como Bluetooth.

## Limitaciones (para una app Ionic / Capacitor)

- **Capacitor no trae NFC incluido:** hay que agregar un plugin de terceros y configurar los permisos de Android e iOS.
- **iPhone (Core NFC):** la app solo puede leer y escribir etiquetas mientras muestra la ventana de lectura del sistema.
  La lectura en segundo plano solo funciona con etiquetas NDEF que tienen un enlace (URL) y es solo de lectura.
  Además, se necesita una cuenta de desarrollador de Apple y el permiso especial de NFC.
- **Emulación de tarjeta y pagos:** cobrar con tarjeta requiere un proveedor de pagos certificado y cumplir normas
  bancarias (PCI). Una app pequeña no puede procesar tarjetas por su cuenta.
- **No funciona en el navegador de la computadora:** Web NFC solo existe en Chrome para Android, así que no se
  puede probar con `ionic serve` en la PC.
- **El usuario debe tener NFC encendido** en los ajustes del teléfono.

## Comparación rápida con Bluetooth BLE (lo que usamos en esta unidad)

| | NFC | Bluetooth BLE |
|---|---|---|
| Alcance | ~4 cm (máx. ~10 cm) | ~10 m o más |
| Velocidad | 106–424 kbps | ~1–2 Mbps |
| Emparejar / conectar | No hace falta | Buscar y conectar |
| Conexión continua | No | Sí |
| Uso típico | Pagos, tarjetas, etiquetas | Impresoras, audífonos, sensores |

## ¿Cómo se podría usar NFC en R Y R Sánchez?

1. **Identificar al cliente:** darle una tarjeta o etiqueta NFC con su código (por ejemplo `CLI-001`). El prestamista
   acerca el teléfono y la app abre directamente la ficha del cliente.
2. **Confirmar la visita de cobro:** leer la etiqueta del cliente como prueba de que el cobrador estuvo allí.
3. **Cobro con tarjeta sin contacto (a futuro):** solo con un proveedor de pagos certificado.

**Conclusión:** para esta unidad elegimos **Bluetooth BLE** porque permite una conexión continua y enviar más
datos (resúmenes y listas) a impresoras o a otros equipos. NFC queda como **mejora futura** para identificar
clientes con tarjetas, que es donde su corto alcance se vuelve una ventaja.

## Fuentes

- Apple Developer · Core NFC: https://developer.apple.com/documentation/corenfc
- Apple Developer · Lectura de etiquetas en segundo plano: https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading
- Android Developers · Conceptos básicos de NFC: https://developer.android.com/develop/connectivity/nfc/nfc
- NFC Forum: https://nfc-forum.org
