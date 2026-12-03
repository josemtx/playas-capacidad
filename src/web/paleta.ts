// La paleta de src/tokens.css para el código que no puede leer variables CSS (los mapas y algunos
// gráficos). Mismos valores: tests/paleta.test.ts comprueba que coinciden.
export const PALETA = {
  azul: "#0038ff",
  azulOscuro: "#0026b4",
  azulClaro: "#97b7f8",
  azulSuave: "#e9f0ff",
  tinta: "#0c1624",
  gris: "#515c6c",
  linea: "#dbe0e8",
  fondo2: "#f3f6fa",
  acento: "#e5b46e",
  acentoOscuro: "#a06024",
  verde: "#1d7d3e",
  verdeClaro: "#8fc990",
  rojoClaro: "#e88f87",
  rojo: "#ba2b28",
} as const;

// Semáforo de cinco pasos, de lo mejor a lo peor; el centro de una escala de opinión es neutro.
export const SEMAFORO = [PALETA.verde, PALETA.verdeClaro, PALETA.linea, PALETA.rojoClaro, PALETA.rojo];
