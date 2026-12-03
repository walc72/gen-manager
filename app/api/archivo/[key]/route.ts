import { readFile } from "node:fs/promises";
import path from "node:path";
import { usuarioActual } from "@/lib/auth";
import { UPLOADS } from "@/lib/db";

export async function GET(_req: Request, ctx: RouteContext<"/api/archivo/[key]">) {
  if (!(await usuarioActual())) return new Response("Sesión requerida", { status: 401 });
  const { key } = await ctx.params;
  if (!/^[\w-]+\.(png|jpg)$/.test(key)) return new Response("no", { status: 400 }); // evita path traversal
  try {
    const buf = await readFile(path.join(UPLOADS, key));
    return new Response(buf, {
      headers: { "content-type": key.endsWith(".png") ? "image/png" : "image/jpeg", "cache-control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("no encontrado", { status: 404 });
  }
}
