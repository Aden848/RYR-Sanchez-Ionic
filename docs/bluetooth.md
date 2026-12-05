# Unidad V - Servicio Bluetooth BLE

## Proyecto R Y R Sanchez
Equipo PAR
Responsable: Aden Sanchez

## Dependencia instalada

@capacitor-community/bluetooth-le@8.4.0

## Ubicacion del servicio

src/app/services/bluetooth.service.ts

## Metodos disponibles

- inicializar(): Inicializa el adaptador Bluetooth.
- escanear(): Busca dispositivos BLE disponibles.
- conectar(id): Establece una conexion con un dispositivo.
- desconectar(): Finaliza la conexion activa.

## Estados disponibles

- dispositivos(): Lista de dispositivos encontrados.
- escaneando(): Indica si hay una busqueda activa.
- conectado(): Identificador del dispositivo conectado o null.
- error(): Mensaje de error o null.

## Integracion con la interfaz

Importar BluetoothService desde services/bluetooth.service.
Utilizar inject(BluetoothService) en el componente.
Ejecutar escanear() desde un boton.
Utilizar dispositivos() para mostrar los resultados.
Ejecutar conectar(id) al seleccionar un dispositivo.
Consultar error() y conectado() despues de cada operacion.
Evitar operaciones simultaneas desde la interfaz.

## Funcionamiento

En navegadores compatibles se utiliza Web Bluetooth.
En plataformas nativas se realiza un escaneo de cinco segundos.
El servicio evita duplicar dispositivos por identificador.
Solo mantiene una conexion activa a la vez.

## Resultados de validacion

- Compilacion Angular correcta.
- Validacion TypeScript sin errores.
- Selector Bluetooth de Chrome comprobado.
- 23 comprobaciones de sincronizacion aprobadas.
- 6 pruebas unitarias aprobadas, con 2 excepciones
  no controladas relacionadas con ion-segment y scrollTo.
- 0 vulnerabilidades detectadas en dependencias de produccion.
- 1 vulnerabilidad alta de desarrollo en tar pendiente.

## Limitaciones y trabajo pendiente

La conexion y desconexion fisicas requieren validacion.
Android requiere configuracion y permisos nativos.
La transferencia requiere un periferico BLE compatible
y definir los UUID del servicio y las caracteristicas GATT.
En web se deben autorizar los servicios GATT necesarios.
Los metodos registran errores en la senal error().
No utilizar datos financieros reales durante las pruebas.

## Distribucion del equipo

Aden: Servicio Bluetooth, deteccion y conexion.
Rafael: Interfaz, transferencia de datos e historial.
Pedro: Configuracion Android y pruebas fisicas.

La pantalla provisional de pruebas no forma parte
de la entrega definitiva.
