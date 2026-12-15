\# Unidad VI – Integración final



\*\*Proyecto:\*\* R Y R Sánchez



\*\*Responsable de integración:\*\* Aden Sánchez



\## Cambios realizados



\- Integración de geolocalización, mapa interactivo, geofencing y acelerómetro.

\- Incorporación del botón de acceso al acelerómetro desde Localización.

\- Configuración de permisos de ubicación en Android.

\- Compilación y generación del APK de depuración.



\## Permisos de Android



Agregar en android/app/src/main/AndroidManifest.xml, antes del cierre de manifest:



```xml

<uses-permission android:name="android.permission.ACCESS\_COARSE\_LOCATION" />

<uses-permission android:name="android.permission.ACCESS\_FINE\_LOCATION" />

```



La carpeta Android está excluida del repositorio. Si se genera nuevamente, deben verificarse estos permisos.



\## Resultados de las pruebas



\- Geofencing: 17 de 17 verificaciones automáticas correctas.

\- Compilación general: exitosa.

\- Ubicación real en Android: precisión reportada de 13 metros.

\- Seguimiento continuo: satisfactorio.

\- Entrada y salida de geocercas: satisfactorio.

\- Acelerómetro: lecturas reales en los tres ejes.

\- Detención del acelerómetro: satisfactoria.

\- Manejo de permisos denegados y GPS desactivado: satisfactorio según las pruebas físicas reportadas.



\## Conclusión



Los tres módulos funcionan de manera integrada en la aplicación Android. Se completaron las ocho verificaciones físicas reportadas y se obtuvieron capturas de evidencia.

