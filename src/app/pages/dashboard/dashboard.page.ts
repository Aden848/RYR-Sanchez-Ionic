import { Component, computed, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonFab,
  IonFabButton,
  IonFabList,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  IonTitle,
  IonToast,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  alertCircle,
  alertCircleOutline,
  arrowDownOutline,
  cashOutline,
  cloudDoneOutline,
  cloudOfflineOutline,
  cloudUploadOutline,
  peopleOutline,
  personAddOutline,
  syncOutline,
  timeOutline,
  trendingUpOutline,
  walletOutline,
} from 'ionicons/icons';

import { DatosService } from '../../services/datos.service';
import { NetworkService } from '../../services/network.service';
import { MENSAJE_CERRADO, mensajeSincronizacion } from '../../utils/mensaje-sincronizacion';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSpinner,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonList,
    IonItem,
    IonIcon,
    IonLabel,
    IonBadge,
    IonButton,
    IonFab,
    IonFabButton,
    IonFabList,
    IonToast,
  ],
})
export class DashboardPage {
  /** AP4 (Rafael): aviso con el resultado de la sincronización manual. */
  readonly mensaje = signal(MENSAJE_CERRADO);

  readonly claseSync = computed(() =>
    this.red.conectado() === false ? 'offline' : this.datos.estadoSincronizacion(),
  );

  readonly iconoSync = computed(() => {
    if (this.red.conectado() === false) return 'cloud-offline-outline';
    switch (this.datos.estadoSincronizacion()) {
      case 'error':
        return 'alert-circle-outline';
      case 'pendiente':
        return 'cloud-upload-outline';
      default:
        return 'cloud-done-outline';
    }
  });

  readonly tituloSync = computed(() => {
    if (this.red.conectado() === false) return 'Modo offline';
    switch (this.datos.estadoSincronizacion()) {
      case 'sincronizando':
        return 'Sincronizando…';
      case 'pendiente':
        return 'Cambios por enviar';
      case 'error':
        return 'Servidor no disponible';
      default:
        return 'Datos sincronizados';
    }
  });

  constructor(
    public datos: DatosService,
    public red: NetworkService,
    private router: Router,
  ) {
    addIcons({
      add,
      alertCircle,
      alertCircleOutline,
      arrowDownOutline,
      cashOutline,
      cloudDoneOutline,
      cloudOfflineOutline,
      cloudUploadOutline,
      peopleOutline,
      personAddOutline,
      syncOutline,
      timeOutline,
      trendingUpOutline,
      walletOutline,
    });
  }

  get prestamosEnCurso() {
    return this.datos.prestamos.filter((p) => p.estado !== 'Pagado');
  }

  /** GESTO 2 + AP4: jalar hacia abajo sincroniza con el servidor. */
  async refrescar(evento: Event): Promise<void> {
    const resultado = await this.datos.sincronizarAhora();
    (evento as RefresherCustomEvent).target.complete();
    this.mensaje.set(mensajeSincronizacion(resultado));
  }

  async sincronizarAhora(): Promise<void> {
    const resultado = await this.datos.sincronizarAhora();
    this.mensaje.set(mensajeSincronizacion(resultado));
  }

  cerrarMensaje(): void {
    this.mensaje.set(MENSAJE_CERRADO);
  }

  navegar(ruta: string, queryParams?: Record<string, string>): void {
    this.router.navigate([ruta], { queryParams });
  }
}
