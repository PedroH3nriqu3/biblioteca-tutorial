import { api } from "../../../shared/api.ts";
import type { Author } from "../types.ts";

/** Corpo JSON enviado no cadastro e na atualização. */
export function readAuthorForm(data: FormData) {
  return { nome: String(data.get("nome")), tipo: String(data.get("tipo")) };
}

export async function saveAuthorPhoto(author: Author, data: FormData): Promise<void> {
  const file = data.get("foto");
  if (file instanceof File && file.size > 0) {
    const form = new FormData();
    form.append("foto", file);
    await api(`/api/autores/${author.id}/foto`, { method: "POST", body: form });
  } else if (data.get("removerFoto") === "on") {
    await api<void>(`/api/autores/${author.id}/foto`, { method: "DELETE" });
  }
}
