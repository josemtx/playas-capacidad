// Página provisional: lista las playas configuradas y enlaza su historia y su panel de datos.
import "./estilos.css";
import type { Playa } from "./nucleo/config.ts";
import { agregadosPlaya } from "./datos/playas.ts";

const playas = import.meta.glob<Playa>("../config/playas/*/playa.json", { eager: true, import: "default" });
const lista = document.querySelector("[data-playas]");
for (const p of Object.values(playas)) {
  const li = document.createElement("li");
  li.textContent = `${p.nombre} · ${p.municipio} (${p.isla})`; // textContent: nunca HTML con datos
  const historia = document.createElement("a");
  historia.href = `./playas/${p.id}/`;
  historia.textContent = "La historia";
  li.append(" · ", historia);
  if (agregadosPlaya(p.id)) {
    const a = document.createElement("a");
    a.href = `./playas/${p.id}/datos/`;
    a.textContent = "Panel de datos";
    li.append(" · ", a);
  }
  lista?.append(li);
}
