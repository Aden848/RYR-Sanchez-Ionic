import { Component, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ActionSheetButton,
  AlertButton,
  AlertInput,
  IonActionSheet,
  IonAlert,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonChip,
  IonContent,
  IonFab,
  IonFabButton,
  IonFabList,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonModal,
  IonNote,
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToast,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  addCircleOutline,
  cashOutline,
  checkmarkCircleOutline,
  close,
  closeCircle,
  documentTextOutline,
  personOutline,
  removeCircleOutline,
  scanOutline,
} from 'ionicons/icons';

import { LongPressDirective } from '../../gestures/long-press.directive';
import { PinchZoomDirective } from '../../gestures/pinch-zoom.directive';
import { DatosService, Prestamo } from '../../services/datos.service';
import { mensajeSincronizacion } from '../../utils/mensaje-sincronizacion';

type Filtro = 'todos' | Prestamo['estado'];

@Component({
  selector: 'app-prestamos',
  templateUrl: './prestamos.page.html',
  styleUrls: ['./prestamos.page.scss'],
  standalone: true,
  imports: [
    DecimalPipe,
    LongPressDirective,
    PinchZoomDirective,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonSegment,
    IonSegmentButton,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonChip,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonBadge,
    IonProgressBar,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonButton,
    IonIcon,
    IonFab,
    IonFabButton,
    IonFabList,
    IonModal,
    IonFooter,
    IonActionSheet,
    IonAlert,
    IonToast,
  ],
})
export class PrestamosPage {
  filtro: Filtro = 'todos';
  clienteFiltro = '';

  // Pagaré (pinch/zoom)
  pagareAbierto = false;
  prestamoPagare: Prestamo | null = null;
  nivelZoom = 1;

  // Menú contextual (long-press)
  menuAbierto = false;
  prestamoSeleccionado: Prestamo | null = null;
  botonesMenu: ActionSheetButton[] = [];

  // Nuevo préstamo
  alertaNuevoAbierta = false;
  camposNuevo: AlertInput[] = [
    { name: 'cliente', type: 'text', placeholder: 'Nombre del cliente' },
    { name: 'capital', type: 'number', placeholder: 'Capital (RD$)', min: 1 },
    { name: 'cuotas', type: 'number', placeholder: 'Cuotas mensuales', min: 1, max: 120 },
  ];
  botonesNuevo: AlertButton[] = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Crear',
      handler: (valores: { cliente?: string; capital?: string; cuotas?: string }) => {
        const cliente = (valores.cliente ?? '').trim();
        const capital = Number(valores.capital);
        const cuotas = Number(valores.cuotas);

        if (!cliente) {
          this.avisar('Ingrese el nombre del cliente.', 'danger');
          return false;
        }

        if (!Number.isFinite(capital) || capital < 1) {
          this.avisar('Ingrese un capital válido.', 'danger');
          return false;
        }

        if (!Number.isSafeInteger(cuotas) || cuotas < 1 || cuotas > 120) {
          this.avisar('Ingrese entre 1 y 120 cuotas mensuales.', 'danger');
          return false;
        }

        try {
          const nuevo = this.datos.agregarPrestamo(cliente, capital, cuotas);
          this.filtro = 'todos';
          this.avisar(`Préstamo ${nuevo.codigo} creado`, 'success');
          return true;
        } catch (error) {
          this.avisar(
            error instanceof Error ? error.message : 'No se pudo crear el préstamo.',
            'danger'
          );
          return false;
        }
      },
    },
  ];

  readonly aviso = signal<{ abierto: boolean; mensaje: string; color?: string }>({ abierto: false, mensaje: '' });

  constructor(
    public datos: DatosService,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    addIcons({
      add,
      addCircleOutline,
      cashOutline,
      checkmarkCircleOutline,
      close,
      closeCircle,
      documentTextOutline,
      personOutline,
      removeCircleOutline,
      scanOutline,
    });

    // Filtro por cliente cuando se llega desde la pantalla de Clientes.
    this.route.queryParamMap.subscribe((params) => {
      this.clienteFiltro = params.get('cliente') ?? '';
    });
  }

  get prestamosFiltrados(): Prestamo[] {
    return this.datos.prestamos.filter(
      (p) =>
        (this.filtro === 'todos' || p.estado === this.filtro) &&
        (!this.clienteFiltro || p.cliente === this.clienteFiltro),
    );
  }

  cambiarFiltro(evento: Event): void {
    this.filtro = ((evento as CustomEvent).detail.value ?? 'todos') as Filtro;
  }

  quitarFiltroCliente(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  colorEstado(estado: Prestamo['estado']): string {
    return estado === 'Activo' ? 'success' : estado === 'Atrasado' ? 'danger' : 'medium';
  }

  formatoMoneda(valor: number): string {
    return 'RD$ ' + valor.toLocaleString('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  saldoPendiente(prestamo: Prestamo): number {
    return this.datos.resumenPrestamo(prestamo).saldoPendiente;
  }

  proximaCuota(prestamo: Prestamo): number {
    return this.datos.resumenPrestamo(prestamo).proximaCuota;
  }

  capitalPendiente(prestamo: Prestamo): number {
    return this.datos.resumenPrestamo(prestamo).capitalPendiente;
  }

  interesesPendientes(prestamo: Prestamo): number {
    return this.datos.resumenPrestamo(prestamo).interesesPendientes;
  }

  /** GESTO 2 — Pull-to-refresh */
  async refrescar(evento: Event): Promise<void> {
    // AP4: sincronización real con el servidor (o aviso de modo offline).
    const resultado = await this.datos.sincronizarAhora();
    (evento as RefresherCustomEvent).target.complete();
    const aviso = mensajeSincronizacion(resultado);
    this.avisar(aviso.texto, aviso.color);
  }

  cerrarAviso(): void {
    this.aviso.update(a => ({ ...a, abierto: false }));
  }

  // Confirmación de pagos
  alertaPagoAbierta = false;
  prestamoPago: Prestamo | null = null;
  mensajePago = '';
  private importePago = 0;
  private cuotasAntesDelPago = 0;

  botonesConfirmarPago: AlertButton[] = [
    {
      text: 'Cancelar',
      role: 'cancel',
    },
    {
      text: 'Confirmar',
      handler: () => this.confirmarPago(),
    },
  ];

  registrarPago(prestamo: Prestamo): void {
    if (
      prestamo.estado === 'Pagado' ||
      prestamo.cuotasPagadas >= prestamo.cuotasTotales
    ) {
      this.avisar('Este préstamo ya está saldado.', 'warning');
      return;
    }

    if (this.alertaPagoAbierta) return;

    const importe = this.proximaCuota(prestamo);
    if (!Number.isFinite(importe) || importe <= 0) {
      this.avisar('No hay un importe de cuota válido.', 'warning');
      return;
    }

    this.prestamoPago = prestamo;
    this.importePago = importe;
    this.cuotasAntesDelPago = prestamo.cuotasPagadas;
    this.mensajePago = `¿Desea registrar ${this.formatoMoneda(importe)} de la cuota ${prestamo.cuotasPagadas + 1}/${prestamo.cuotasTotales} del préstamo ${prestamo.codigo}?`;
    this.alertaPagoAbierta = true;
  }

  confirmarPago(): void {
    const codigo = this.prestamoPago?.codigo;
    this.prestamoPago = null;

    const prestamo = this.datos.prestamos.find(
      p => p.codigo === codigo
    );

    if (
      !prestamo ||
      prestamo.estado === 'Pagado' ||
      prestamo.cuotasPagadas >= prestamo.cuotasTotales
    ) {
      this.avisar('No hay una cuota pendiente válida.', 'warning');
      return;
    }

    if (
      prestamo.cuotasPagadas !== this.cuotasAntesDelPago ||
      this.proximaCuota(prestamo) !== this.importePago
    ) {
      this.avisar('El préstamo cambió. Confirme nuevamente el pago.', 'warning');
      return;
    }

    const importe = this.importePago;
    this.datos.registrarPago(prestamo.codigo);

    this.avisar(
      prestamo.cuotasPagadas === prestamo.cuotasTotales
        ? `Pago de ${this.formatoMoneda(importe)}. ¡${prestamo.codigo} quedó saldado!`
        : `Cuota ${prestamo.cuotasPagadas}/${prestamo.cuotasTotales} registrada: ${this.formatoMoneda(importe)}`,
      'success'
    );
  }
  /** GESTO 3 — abre el pagaré para hacer pinch/zoom */
  abrirPagare(prestamo: Prestamo | null): void {
    this.prestamoPagare = prestamo;
    this.nivelZoom = 1;
    this.pagareAbierto = true;
  }

  cerrarPagare(): void {
    this.pagareAbierto = false;
  }

  /** GESTO 4 — Long-press sobre la tarjeta del préstamo */
  abrirMenuContextual(prestamo: Prestamo): void {
    this.prestamoSeleccionado = prestamo;
    const pagado = prestamo.estado === 'Pagado';
    this.botonesMenu = [
      {
        text: pagado ? 'Préstamo saldado' : 'Registrar pago',
        icon: 'checkmark-circle-outline',
        handler: () => {
          if (!pagado) {
            this.registrarPago(prestamo);
          }
        },
      },
      { text: 'Ver pagaré', icon: 'document-text-outline', handler: () => this.abrirPagare(prestamo) },
      {
        text: 'Ver solo los préstamos de ' + prestamo.cliente,
        icon: 'person-outline',
        handler: () => {
          this.router.navigate([], { relativeTo: this.route, queryParams: { cliente: prestamo.cliente }, replaceUrl: true });
        },
      },
      { text: 'Cancelar', role: 'cancel', icon: 'close' },
    ];
    this.menuAbierto = true;
  }

  private avisar(mensaje: string, color?: string): void {
    this.aviso.set({ abierto: false, mensaje, color });
    setTimeout(() => this.aviso.update(a => ({ ...a, abierto: true })));
  }
}
