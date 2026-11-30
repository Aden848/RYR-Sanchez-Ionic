import { Injectable } from '@angular/core';
import { Storage } from '@ionic/storage-angular';

@Injectable({
  providedIn: 'root'
})
export class StorageService {

  private readonly storage = new Storage();
  private readonly inicializacion: Promise<Storage>;

  constructor() {
    this.inicializacion = this.storage.create();
  }

  // Guardar datos localmente
  async guardar<T>(clave: string, datos: T): Promise<void> {
    const db = await this.inicializacion;
    await db.set(clave, datos);
  }

  // Recuperar datos almacenados
  async obtener<T>(clave: string): Promise<T | null> {
    const db = await this.inicializacion;
    return await db.get(clave);
  }

  // Eliminar un registro almacenado
  async eliminar(clave: string): Promise<void> {
    const db = await this.inicializacion;
    await db.remove(clave);
  }
}