import { randomUUID } from "node:crypto";
import { sql } from "../../../../infrastructure/postgres";
import { deleteAuthorPhoto, getAuthorPhoto, putAuthorPhoto } from "../../../../infrastructure/rustfs";
import { inTransaction } from "../../../../infrastructure/transaction";
import { InvalidInput, NotFound } from "../../../../shared/errors";
import { findAuthor } from "../../infrastructure/authors";
import { invalidateAuthorSearch } from "../../infrastructure/searchCache";

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const PHOTO_TYPES = {
  "image/jpeg": { extension: "jpg", signature: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", signature: (bytes: Uint8Array) => bytes.subarray(0, 8).join(",") === "137,80,78,71,13,10,26,10" },
  "image/webp": { extension: "webp", signature: (bytes: Uint8Array) =>
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP" },
} as const;

async function readPhoto(file: File): Promise<{ bytes: Uint8Array; extension: string }> {
  if (file.size === 0 || file.size > MAX_PHOTO_SIZE) {
    throw new InvalidInput("A foto deve ter entre 1 byte e 5 MiB");
  }
  const type = PHOTO_TYPES[file.type as keyof typeof PHOTO_TYPES];
  if (!type) throw new InvalidInput("Formato inválido: use uma imagem JPEG, PNG ou WebP");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!type.signature(bytes)) throw new InvalidInput("O conteúdo do arquivo não corresponde ao formato informado");
  return { bytes, extension: type.extension };
}

export async function uploadAuthorPhoto(id: number, file: File): Promise<string> {
  const author = await findAuthor(sql, id);
  const { bytes, extension } = await readPhoto(file);
  const key = `autores/${id}/${randomUUID()}.${extension}`;
  await putAuthorPhoto(key, bytes, file.type);

  try {
    await inTransaction(async (tx) => {
      const updated = await tx`
        UPDATE autores SET foto_chave = ${key}, foto_tipo = ${file.type}
        WHERE id = ${id} RETURNING id
      ` as { id: number }[];
      if (!updated.length) throw new NotFound("Autor não encontrado");
    });
  } catch (error) {
    try {
      await deleteAuthorPhoto(key);
    } catch (cleanupError) {
      console.error("Não foi possível limpar foto órfã do autor:", (cleanupError as Error).message);
    }
    throw error;
  }

  if (author.photoKey) {
    try {
      await deleteAuthorPhoto(author.photoKey);
    } catch (error) {
      console.warn("Foto anterior do autor não removida do RustFS:", (error as Error).message);
    }
  }
  await invalidateAuthorSearch();
  return `/api/autores/${id}/foto?v=${encodeURIComponent(key)}`;
}

export async function removeAuthorPhoto(id: number): Promise<void> {
  const author = await findAuthor(sql, id);
  if (!author.photoKey) return;
  await inTransaction(async (tx) => {
    await tx`UPDATE autores SET foto_chave = NULL, foto_tipo = NULL WHERE id = ${id}`;
  });
  try {
    await deleteAuthorPhoto(author.photoKey);
  } catch (error) {
    console.warn("Foto removida do cadastro, mas não do RustFS:", (error as Error).message);
  }
  await invalidateAuthorSearch();
}

export async function readAuthorPhoto(id: number): Promise<{ body: Uint8Array; contentType: string }> {
  const author = await findAuthor(sql, id);
  if (!author.photoKey || !author.photoType) throw new NotFound("Foto do autor não encontrada");
  const photo = await getAuthorPhoto(author.photoKey);
  if (!photo) throw new NotFound("Foto do autor não encontrada");
  return { body: photo.body, contentType: author.photoType };
}

