\# Unidad VI – Sensores y Android



\## Proyecto R Y R Sánchez



\*\*Responsable:\*\* Aden Sánchez  

\*\*Matrícula:\*\* 100076641  

\*\*Equipo:\*\* PAR



\## 1. Objetivo



Implementar el servicio de sensores de movimiento mediante el acelerómetro del dispositivo móvil.



\## 2. Tecnologías utilizadas



\- Ionic y Angular.

\- Capacitor Motion 8.0.1.

\- Angular Signals.

\- Android Studio.

\- Java JDK 21.

\- Android SDK 36.



\## 3. Implementación



Se creó el servicio `src/app/services/sensores.service.ts`, encargado de obtener las lecturas del acelerómetro en los ejes X, Y y Z, expresadas en m/s² e incluyendo la gravedad.



El servicio permite iniciar y detener la lectura, actualizar los valores en tiempo real y mostrar mensajes de error cuando no se reciben datos válidos.



También se implementó una pantalla de pruebas para comprobar el funcionamiento del sensor.



\## 4. Pruebas físicas



| Prueba | Resultado |

|---|---|

| Apertura de la aplicación | Correcto |

| Activación del acelerómetro | Correcto |

| Lectura de los tres ejes | Correcto |

| Detención y limpieza de valores | Correcto |

| Reactivación del sensor | Correcto |



\## 5. Compilación para Android



```bash

npm install

npm run build

npx cap add android

npx cap sync android

cd android

```



En Windows, ejecutar:



```powershell

.\\gradlew.bat assembleDebug

```



El comando `npx cap add android` solo es necesario si la plataforma Android todavía no existe.



La carpeta Android se genera localmente y se mantiene excluida del repositorio según la configuración actual del proyecto.



\## 6. Conclusión



Se comprobó el funcionamiento del acelerómetro en un dispositivo Android real, obteniendo lecturas de movimiento y permitiendo controlar su activación y detención.



Queda pendiente la integración final con los módulos de geolocalización, mapa y geofencing desarrollados por los demás integrantes del equipo.

