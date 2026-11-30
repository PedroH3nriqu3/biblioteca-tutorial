import { inTransaction } from "../../../../infrastructure/transaction";
import { deleteAuthorPhoto } from "../../../../infrastructure/rustfs";
import { RuleConflict } from "../../../../shared/errors";
import type { AuthorshipIntegration } from "../../domain/AuthorshipIntegration";
import { findAuthor } from "../../infrastructure/authors";
import { invalidateAuthorSearch } from "../../infrastructure/searchCache";

export async function deleteAuthor(id: number, integration: AuthorshipIntegration): Promise<void> {
  const photoKey = await inTransaction(async (tx) => {
    const author = await findAuthor(tx, id);
    if (await integration.countBooks(tx, id) > 0) throw new RuleConflict("Autor possui livros e não pode ser excluído");
    await tx`DELETE FROM autores WHERE id = ${id}`;
    return author.photoKey;
  });
  await invalidateAuthorSearch();
  if (photoKey) {
    try {
      await deleteAuthorPhoto(photoKey);
    } catch (error) {
      console.warn("Autor excluído, mas sua foto não foi removida do RustFS:", (error as Error).message);
    }
  }
}