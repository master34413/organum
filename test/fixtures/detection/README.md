# Muestras de detección

Fragmentos reducidos de [GitHub Topics](https://github.com/topics/bookmarks) y [Books to Scrape](https://books.toscrape.com/). Se conservaron los enlaces y encabezados relevantes, sin scripts, cookies ni imágenes externas. Los casos de redes sociales son sintéticos.

Ejecutar desde la raíz de la extensión con `node scripts/check-detection.mjs`. Playwright intercepta las navegaciones y la redirección de prueba. El ensayo de 1.000 tarjetas mide la función local en 250 objetivos por modo, sin renderizado del dock, guardado ni latencia de red. Los tiempos dependen del equipo y de la precisión del reloj del navegador.
