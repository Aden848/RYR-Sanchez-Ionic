import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'home',
    loadComponent: () => import('./home/home.page').then((m) => m.HomePage),
  },
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./pages/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'clientes',
    loadComponent: () => import('./pages/clientes/clientes.page').then((m) => m.ClientesPage),
  },
  {
    path: 'prestamos',
    loadComponent: () => import('./pages/prestamos/prestamos.page').then((m) => m.PrestamosPage),
  },
  {
    // Unidad V (Rafael): pantalla de conectividad Bluetooth.
    path: 'conectividad',
    loadComponent: () => import('./pages/conectividad/conectividad.page').then((m) => m.ConectividadPage),
  },
  {
    // Unidad VI (Rafael): mapa interactivo y geofencing.
    path: 'localizacion',
    loadComponent: () => import('./pages/localizacion/localizacion.page').then((m) => m.LocalizacionPage),
  },
  {
    path: 'configuracion',
    loadComponent: () => import('./pages/configuracion/configuracion.page').then((m) => m.ConfiguracionPage),
  },
  {
    path: 'prueba-sensores',
    loadComponent: () => import('./pages/prueba-sensores/prueba-sensores.page').then((m) => m.PruebaSensoresPage),
  },
];
