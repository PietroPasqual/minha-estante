// Baixa todos os baldes do Storage. Rode com NODE_PATH ou de dentro de
// app-react/ (onde @supabase/supabase-js está instalado):
//   cd app-react && SUPABASE_URL=... SERVICE_ROLE=... DESTINO=... node ../supabase/backup/baixar-storage.mjs
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

// ESM resolve pacotes a partir da pasta do SCRIPT; aqui o pacote mora em
// app-react/, que é o cwd — por isso a resolução manual.
const req = createRequire(join(process.cwd(), "package.json"));
const { createClient } = await import(pathToFileURL(req.resolve("@supabase/supabase-js")).href);
const sb = createClient(process.env.SUPABASE_URL, process.env.SERVICE_ROLE);
const destino = process.env.DESTINO;
const PAGINA = 100;

async function baixarPasta(bucket, prefixo = "") {
  // Paginado: sem isso um bucket grande sairia cortado, sem erro nenhum.
  for (let offset = 0; ; offset += PAGINA) {
    const { data, error } = await sb.storage.from(bucket).list(prefixo, { limit: PAGINA, offset });
    if (error) throw error;
    if (!data.length) return;
    for (const item of data) {
      const caminho = prefixo ? `${prefixo}/${item.name}` : item.name;
      if (!item.id) { await baixarPasta(bucket, caminho); continue; }
      const { data: blob, error: e2 } = await sb.storage.from(bucket).download(caminho);
      if (e2) throw e2;
      const alvo = join(destino, bucket, caminho);
      await mkdir(dirname(alvo), { recursive: true });
      await writeFile(alvo, Buffer.from(await blob.arrayBuffer()));
      console.log(alvo);
    }
    if (data.length < PAGINA) return;
  }
}

for (const bucket of ["avatars", "capas", "posts"]) await baixarPasta(bucket);
