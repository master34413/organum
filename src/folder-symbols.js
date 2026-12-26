// Persist only stable identifiers. A missing or unknown symbol uses the default folder.
export const folderSymbols = Object.freeze([
  'folder', 'images', 'graduation-cap', 'laptop', 'sparkles', 'palette',
  'lightbulb', 'briefcase-business', 'house', 'shopping-bag', 'plane',
  'book-open', 'heart', 'music', 'camera', 'film', 'globe', 'code-xml',
  'gamepad-2', 'pen-tool', 'layers', 'bookmark', 'star'
]);
export const folderSymbol = id => folderSymbols.includes(id) ? id : 'folder';

export const symbolLabels='Carpeta|Imágenes|Estudios|Portátil|Destellos|Paleta|Ideas|Trabajo|Casa|Compras|Viajes|Lectura|Favoritos|Música|Cámara|Película|Web|Código|Juegos|Diseño|Capas|Marcador|Estrella'.split('|');

export function suggestSymbol(name){
  const words=name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().split(/[^a-z]+/);
  const rules=[
    ['lightbulb','inspiracion inspiration ideas'],
    ['plane','viajes viaje travel flights'],
    ['music','musica music playlist'],
    ['graduation-cap','estudio estudios cursos escuela school learning'],
    ['code-xml','codigo code desarrollo development programming'],
    ['briefcase-business','trabajo work business'],
    ['shopping-bag','compras shopping'],
    ['book-open','lectura lecturas libros books reading'],
    ['images','fotos imagenes photos images'],
    ['palette','diseno design arte art']
  ];
  return rules.find(([,terms])=>terms.split(' ').some(term=>words.includes(term)))?.[0]||'folder';
}
