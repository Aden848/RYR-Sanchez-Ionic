// Unidad VI (Rafael Estevez): pantalla de localización.
// Mapa interactivo con Leaflet + OpenStreetMap, marcador de ubicación actual (servicio de Pedro),
// distancias con la fórmula de Haversine y geofencing por zonas.
import { AfterViewInit, Component, ElementRef, OnDestroy, effect, inject, signal, viewChild } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  AlertButton,
  AlertInput,
  IonAlert,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonSpinner,
  IonTitle,
  IonToast,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircleOutline,
  alertCircleOutline,
  closeCircleOutline,
  enterOutline,
  exitOutline,
  flaskOutline,
  locateOutline,
  locationOutline,
  navigateOutline,
  pinOutline,
  stopCircleOutline,
  trashOutline,
} from 'ionicons/icons';
import * as L from 'leaflet';

import { GeocercasService } from '../../services/geocercas.service';
import { GeolocalizacionService } from '../../services/geolocalizacion.service';
import { Coordenada, formatearDistancia } from '../../utils/geocercas';

/** Centro inicial del mapa: Santo Domingo (se cambia al obtener la ubicación). */
const CENTRO_INICIAL: L.LatLngTuple = [18.4861, -69.9312];

type ModoMapa = 'normal' | 'agregar' | 'simular';

interface Aviso {
  abierto: boolean;
  mensaje: string;
  color: 'success' | 'danger' | 'primary';
  icono: string;
}

@Component({
  selector: 'app-localizacion',
  templateUrl: './localizacion.page.html',
  styleUrls: ['./localizacion.page.scss'],
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    DecimalPipe,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonCard,
    IonCardContent,
    IonButton,
    IonIcon,
    IonSpinner,
    IonList,
    IonItem,
    IonLabel,
    IonBadge,
    IonAlert,
    IonToast,
  ],
})
export class LocalizacionPage implements AfterViewInit, OnDestroy {
  readonly geo = inject(GeolocalizacionService);
  readonly geocercas = inject(GeocercasService);

  private readonly contenedorMapa = viewChild.required<ElementRef<HTMLDivElement>>('mapa');

  readonly modo = signal<ModoMapa>('normal');
  readonly buscando = signal(false);
  readonly aviso = signal<Aviso>({ abierto: false, mensaje: '', color: 'primary', icono: 'location-outline' });

  // Alerta para crear una zona.
  readonly alertaZonaAbierta = signal(false);
  private centroPendiente: Coordenada | null = null;
  readonly inputsZona: AlertInput[] = [
    { name: 'nombre', type: 'text', placeholder: 'Nombre (ej. Casa de Juan Pérez)', attributes: { maxlength: 40 } },
    { name: 'radio', type: 'number', value: 100, placeholder: 'Radio en metros', min: 10, max: 5000 },
  ];
  readonly botonesZona: AlertButton[] = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Guardar',
      handler: (datos: { nombre?: string; radio?: string | number }) => this.guardarZona(datos),
    },
  ];

  // Alerta para borrar los eventos.
  readonly alertaEventosAbierta = signal(false);
  readonly botonesEventos: AlertButton[] = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Borrar',
      role: 'destructive',
      handler: () => {
        this.geocercas.borrarEventos();
        this.mostrar(true, 'Eventos borrados');
      },
    },
  ];

  readonly formatearDistancia = formatearDistancia;

  private mapa: L.Map | null = null;
  /** Se activa cuando Leaflet ya creó el mapa, para que los efectos lo dibujen. */
  private readonly mapaListo = signal(false);
  private capaZonas: L.LayerGroup | null = null;
  private marcadorUbicacion: L.CircleMarker | null = null;
  private circuloPrecision: L.Circle | null = null;
  private primeraUbicacion = true;

  constructor() {
    addIcons({
      addCircleOutline,
      alertCircleOutline,
      closeCircleOutline,
      enterOutline,
      exitOutline,
      flaskOutline,
      locateOutline,
      locationOutline,
      navigateOutline,
      pinOutline,
      stopCircleOutline,
      trashOutline,
    });

    // Marcador de la ubicación actual.
    effect(() => {
      const posicion = this.geocercas.posicion();
      if (!this.mapaListo() || !this.mapa || !posicion) return;
      this.dibujarUbicacion(posicion.latitud, posicion.longitud, posicion.precision, posicion.simulada);
    });

    // Círculos de las zonas (verde = dentro, azul = fuera).
    effect(() => {
      const resultados = this.geocercas.resultados();
      if (!this.mapaListo() || !this.mapa || !this.capaZonas) return;

      this.capaZonas.clearLayers();
      for (const { geocerca, estado, distancia } of resultados) {
        const dentro = estado === 'dentro';
        L.circle([geocerca.latitud, geocerca.longitud], {
          radius: geocerca.radio,
          color: dentro ? '#1f8f4d' : '#0b1736',
          weight: 2,
          fillColor: dentro ? '#2dd36f' : '#3b5bdb',
          fillOpacity: dentro ? 0.25 : 0.12,
        })
          .bindTooltip(
            `<strong>${escaparHtml(geocerca.nombre)}</strong><br>${dentro ? 'Dentro' : 'Fuera'} · ${formatearDistancia(distancia)}`,
          )
          .addTo(this.capaZonas);
      }
    });

    // Avisos de entrada y salida.
    let ultimoAviso = 0;
    effect(() => {
      const aviso = this.geocercas.aviso();
      if (!aviso || aviso.id === ultimoAviso) return;
      ultimoAviso = aviso.id;
      const { evento } = aviso;
      this.mostrar(
        true,
        evento.tipo === 'entrada' ? `Entraste a "${evento.nombre}"` : `Saliste de "${evento.nombre}"`,
        evento.tipo === 'entrada' ? 'enter-outline' : 'exit-outline',
      );
    });

    // Errores del GPS (permiso denegado, GPS apagado, tiempo agotado).
    effect(() => {
      const error = this.geo.error();
      if (error) this.mostrar(false, error);
    });
  }

  // ------------------------------------------------------------------- mapa

  ngAfterViewInit(): void {
    const mapa = L.map(this.contenedorMapa().nativeElement, { zoomControl: true }).setView(CENTRO_INICIAL, 13);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa);

    this.capaZonas = L.layerGroup().addTo(mapa);
    mapa.on('click', (e: L.LeafletMouseEvent) => this.alTocarMapa(e.latlng));
    this.mapa = mapa;

    // Ionic termina de dar tamaño a la pantalla después de crearla.
    setTimeout(() => mapa.invalidateSize(), 300);

    // Los efectos dibujan ahora lo que ya había (zonas guardadas o una ubicación previa).
    this.mapaListo.set(true);
  }

  ionViewDidEnter(): void {
    this.mapa?.invalidateSize();
  }

  ngOnDestroy(): void {
    this.mapaListo.set(false);
    this.mapa?.remove();
    this.mapa = null;
    this.capaZonas = null;
    this.marcadorUbicacion = null;
    this.circuloPrecision = null;
  }

  private dibujarUbicacion(lat: number, lng: number, precision: number | null, simulada: boolean): void {
    if (!this.mapa) return;
    const punto: L.LatLngTuple = [lat, lng];
    const color = simulada ? '#d4af37' : '#1e6fff';

    if (!this.marcadorUbicacion) {
      this.marcadorUbicacion = L.circleMarker(punto, {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: color,
        fillOpacity: 1,
      }).addTo(this.mapa);
    } else {
      this.marcadorUbicacion.setLatLng(punto).setStyle({ fillColor: color });
    }
    this.marcadorUbicacion.bindTooltip(simulada ? 'Posición de prueba' : 'Estás aquí');

    if (precision && precision > 0) {
      if (!this.circuloPrecision) {
        this.circuloPrecision = L.circle(punto, {
          radius: precision,
          color: '#1e6fff',
          weight: 1,
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(this.mapa);
      } else {
        this.circuloPrecision.setLatLng(punto).setRadius(precision);
      }
    } else if (this.circuloPrecision) {
      this.circuloPrecision.remove();
      this.circuloPrecision = null;
    }

    if (this.primeraUbicacion) {
      this.primeraUbicacion = false;
      this.mapa.setView(punto, 16);
    }
  }

  private alTocarMapa(latlng: L.LatLng): void {
    const punto = { latitud: latlng.lat, longitud: latlng.lng };

    if (this.modo() === 'agregar') {
      this.modo.set('normal');
      this.pedirDatosZona(punto);
    } else if (this.modo() === 'simular') {
      this.geocercas.simularPosicion(punto);
    }
  }

  centrar(): void {
    const posicion = this.geocercas.posicion();
    if (this.mapa && posicion) {
      this.mapa.setView([posicion.latitud, posicion.longitud], Math.max(this.mapa.getZoom(), 16));
    } else {
      this.mostrar(false, 'Todavía no hay una ubicación. Toca "Mi ubicación".');
    }
  }

  // -------------------------------------------------------------------- GPS

  async obtenerUbicacion(): Promise<void> {
    this.buscando.set(true);
    try {
      const ubicacion = await this.geo.obtenerUbicacionActual();
      if (ubicacion) {
        this.geocercas.simularPosicion(null);
        this.primeraUbicacion = true;
        this.dibujarUbicacion(ubicacion.latitud, ubicacion.longitud, ubicacion.precision, false);
        this.mostrar(true, `Ubicación encontrada (precisión ${Math.round(ubicacion.precision)} m)`);
      }
    } finally {
      this.buscando.set(false);
    }
  }

  async alternarRastreo(): Promise<void> {
    if (this.geo.rastreando()) {
      await this.geo.detenerRastreo();
      this.mostrar(true, 'Seguimiento detenido. El geofencing ya no se actualiza.');
      return;
    }

    const activo = await this.geo.iniciarRastreo();
    if (activo) {
      this.geocercas.simularPosicion(null);
      this.mostrar(true, 'Seguimiento activado: el geofencing se revisa al moverte');
    }
  }

  // ------------------------------------------------------------------ zonas

  agregarEnMiUbicacion(): void {
    const posicion = this.geocercas.posicion();
    if (!posicion) {
      this.mostrar(false, 'Primero obtén tu ubicación o toca el mapa para elegir el lugar');
      return;
    }
    this.pedirDatosZona(posicion);
  }

  alternarModo(modo: Exclude<ModoMapa, 'normal'>): void {
    const nuevo = this.modo() === modo ? 'normal' : modo;
    this.modo.set(nuevo);

    if (nuevo === 'agregar') {
      this.mostrar(true, 'Toca el mapa donde quieres la zona', 'pin-outline');
    } else if (nuevo === 'simular') {
      this.mostrar(true, 'Modo prueba: toca el mapa para mover tu posición', 'flask-outline');
    }
  }

  salirDeModoPrueba(): void {
    this.modo.set('normal');
    this.geocercas.simularPosicion(null);
    this.mostrar(true, 'Modo prueba desactivado. Se usa otra vez el GPS.');
  }

  eliminarZona(id: string, nombre: string): void {
    this.geocercas.eliminarZona(id);
    this.mostrar(true, `Zona "${nombre}" eliminada`);
  }

  verZona(lat: number, lng: number, radio: number): void {
    this.mapa?.fitBounds(L.latLng(lat, lng).toBounds(radio * 2.4));
  }

  private pedirDatosZona(centro: Coordenada): void {
    this.centroPendiente = centro;
    this.alertaZonaAbierta.set(true);
  }

  private guardarZona(datos: { nombre?: string; radio?: string | number }): boolean {
    if (!this.centroPendiente) return true;

    const resultado = this.geocercas.agregarZona(datos.nombre ?? '', Number(datos.radio), this.centroPendiente);
    this.mostrar(resultado.ok, resultado.mensaje);

    if (resultado.ok) {
      this.centroPendiente = null;
      return true;
    }
    return false; // Deja la alerta abierta para corregir los datos.
  }

  cerrarAlertaZona(): void {
    this.alertaZonaAbierta.set(false);
  }

  // ------------------------------------------------------------------ avisos

  private mostrar(ok: boolean, mensaje: string, icono?: string): void {
    this.aviso.set({
      abierto: false,
      mensaje,
      color: ok ? 'success' : 'danger',
      icono: icono ?? (ok ? 'location-outline' : 'alert-circle-outline'),
    });
    setTimeout(() => this.aviso.update((a) => ({ ...a, abierto: true })));
  }

  cerrarAviso(): void {
    this.aviso.update((a) => ({ ...a, abierto: false }));
  }

  textoPermiso(): string {
    switch (this.geo.permiso()) {
      case 'concedido':
        return 'Permitido';
      case 'denegado':
        return 'Denegado';
      case 'pendiente':
        return 'Sin responder';
      default:
        return 'Sin revisar';
    }
  }
}

const ENTIDADES_HTML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ENTIDADES_HTML[c] ?? c);
}
