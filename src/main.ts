// Página provisional: lista las playas configuradas (prueba de que la web lee config/playas/ sin código propio de cada playa).
import type { Playa } from "./nucleo/config.ts";

const playas = import.meta.glob<Playa>("../config/playas/*/playa.json", { eager: true, import: "default" });
const lista = document.querySelector("[data-playas]");
for (const p of Object.values(playas)) {
  const li = document.createElement("li");
  li.textContent = `${p.nombre} · ${p.municipio} (${p.isla})`; // textContent: nunca HTML con datos
  lista?.append(li);
}
