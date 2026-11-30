import type { Hono } from "hono";
import { InvalidInput } from "../../../../shared/errors";
import { parseId } from "../../../../shared/validation";
import { readAuthorPhoto, removeAuthorPhoto, uploadAuthorPhoto } from "./authorPhotos";

/** Fotos privadas no RustFS, servidas pela API para não expor o bucket. */
export function registerRoutes(api: Hono): void {
  api.post("/autores/:id/foto", async (c) => {
    const id = parseId(c.req.param("id"));
    const form = await c.req.formData();
    const file = form.get("foto");
    if (!(file instanceof File)) throw new InvalidInput("Envie uma imagem no campo foto");
    return c.json({ fotoUrl: await uploadAuthorPhoto(id, file) }, 201);
  });

  api.get("/autores/:id/foto", async (c) => {
    const { body, contentType } = await readAuthorPhoto(parseId(c.req.param("id")));
    return new Response(body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  api.delete("/autores/:id/foto", async (c) => {
    await removeAuthorPhoto(parseId(c.req.param("id")));
    return c.body(null, 204);
  });
}
