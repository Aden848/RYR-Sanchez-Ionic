// Solo para la prueba en Node: sustituye los plugins nativos y permite importar sin extensión .js
const STUBS = {
  '@ionic/storage-angular': new URL('./stubs/storage-angular.mjs', import.meta.url).href,
  '@capacitor/network': new URL('./stubs/network.mjs', import.meta.url).href,
};
export async function resolve(specifier, context, next) {
  if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
  try {
    return await next(specifier, context);
  } catch (e) {
    if (specifier.startsWith('.')) return next(specifier + '.js', context);
    throw e;
  }
}
