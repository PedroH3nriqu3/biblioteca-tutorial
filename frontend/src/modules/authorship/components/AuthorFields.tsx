import { Field } from "../../../shared/ui/fields.tsx";
import type { Author } from "../types.ts";

/** Campos usados no cadastro e na atualização do autor. */
export function AuthorFields({ author }: { author: Author | null }) {
  return <>
    <Field name="nome" label="Nome"><input id="nome" name="nome" required defaultValue={author?.nome} /></Field>
    <Field name="tipo" label="Categoria"><select id="tipo" name="tipo" required defaultValue={author?.tipo ?? "literatura"}><option value="literatura">Literatura</option><option value="didatico">Didático</option></select></Field>
    <Field name="foto" label="Foto do autor" hint="JPEG, PNG ou WebP; até 5 MiB. Se não selecionar arquivo, a foto atual será mantida.">
      <input id="foto" name="foto" type="file" accept="image/jpeg,image/png,image/webp" />
    </Field>
    {author?.fotoUrl && <>
      <img className="author-photo-preview" src={author.fotoUrl} alt={`Foto de ${author.nome}`} />
      <label className="confirmation"><input name="removerFoto" type="checkbox" /> Remover a foto atual</label>
    </>}
  </>;
}
