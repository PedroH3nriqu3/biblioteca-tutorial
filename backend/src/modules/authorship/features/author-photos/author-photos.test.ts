import { expect, test } from "bun:test";
import { api, testAuthor } from "#tests/api";

const rustfsTest = process.env.RUSTFS_ENDPOINT ? test : test.skip;
const pngSignature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

function photoForm(type = "image/png", bytes = pngSignature): FormData {
  const form = new FormData();
  form.append("foto", new File([bytes], `foto.${type.split("/")[1]}`, { type }));
  return form;
}

test("UC25: rejeita formato ou assinatura de imagem inválida", async () => {
  const author = await testAuthor();
  const invalidType = photoForm("image/gif");
  const invalidResponse = await api("POST", `/autores/${author.id}/foto`, invalidType);
  expect(invalidResponse.status).toBe(400);
  expect((await api("POST", `/autores/${author.id}/foto`, photoForm("image/png", new Uint8Array([1, 2, 3])))).status).toBe(400);
});

rustfsTest("UC25: armazena, serve e remove foto privada no RustFS", async () => {
  const author = await testAuthor();
  const saved = await api("POST", `/autores/${author.id}/foto`, photoForm());
  expect(saved.status).toBe(201);
  const { fotoUrl } = await saved.json<{ fotoUrl: string }>();

  const search = await api("GET", `/autores?q=${encodeURIComponent(author.nome)}`);
  const records = await search.json<{ id: number; fotoUrl: string | null }[]>();
  expect(records.find((item) => item.id === author.id)?.fotoUrl).toBe(fotoUrl);

  const photo = await api("GET", `/autores/${author.id}/foto`);
  expect(photo.status).toBe(200);
  expect(photo.headers.get("content-type")).toBe("image/png");
  expect(new Uint8Array(await photo.arrayBuffer())).toEqual(pngSignature);

  expect((await api("DELETE", `/autores/${author.id}/foto`)).status).toBe(204);
  expect((await api("GET", `/autores/${author.id}/foto`)).status).toBe(404);
});
