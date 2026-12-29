\# Proyecto final — R Y R Sánchez



\*\*Asignatura:\*\* Programación de dispositivos móviles  

\*\*Responsable:\*\* Aden Sánchez  

\*\*Matrícula:\*\* 100076641  

\*\*Equipo:\*\* PAR



\## Objetivo



Mejorar el módulo de gestión de préstamos y pagos de la aplicación móvil R Y R Sánchez, desarrollada con Ionic, Angular y Capacitor.



\## Funcionalidades implementadas



\- Validación de los datos al crear préstamos.

\- Cálculo del interés mensual del 20 % sobre el capital pendiente.

\- Distribución del capital entre las cuotas mensuales.

\- Visualización del capital, intereses y saldo pendiente.

\- Confirmación del importe antes de registrar un pago.

\- Liquidación automática al completar todas las cuotas.

\- Prevención de pagos adicionales en préstamos saldados.

\- Compatibilidad con los préstamos registrados anteriormente.

\- Persistencia de datos mediante el almacenamiento local.



\## Prueba de funcionamiento



Se registró un préstamo de RD$12,000 a dos meses, obteniendo los siguientes resultados:



| Concepto | Primera cuota | Segunda cuota |

|---|---:|---:|

| Abono al capital | RD$6,000 | RD$6,000 |

| Intereses | RD$2,400 | RD$1,200 |

| Importe de la cuota | RD$8,400 | RD$7,200 |

| Saldo pendiente después del pago | RD$7,200 | RD$0 |



El total de intereses fue de RD$3,600 y el total pagado de RD$15,600.



\## Pruebas automatizadas



Se implementaron 15 verificaciones utilizando el servicio real de datos y un almacenamiento simulado.



\- Pruebas ejecutadas: 15.

\- Pruebas aprobadas: 15.

\- Pruebas fallidas: 0.

\- Porcentaje de éxito: 100 %.



\## Ejecución de las pruebas



```bash

npx ngc -p pruebas/tsconfig.prueba.json

node --import ./pruebas/register.mjs pruebas/prueba-prestamos.mjs

```



\## Resultados



La aplicación compiló correctamente y superó las pruebas manuales y automatizadas del módulo de préstamos. Se conservaron las funcionalidades anteriores del proyecto.



El cálculo utiliza un plan mensual de cuotas sin capitalización de intereses. La acumulación automática por fechas de vencimiento no forma parte de esta implementación. La sincronización con el servidor deberá verificarse durante la integración final del equipo.



\## Conclusión



Las mejoras realizadas permiten gestionar los préstamos de manera más organizada, controlar los pagos, reducir errores de registro y conocer el saldo pendiente de cada préstamo.

