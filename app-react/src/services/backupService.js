import * as estanteService from "./estanteService";

// ---------- Camada de serviço: Backup ----------
// Exporta as obras num JSON e importa de volta sem duplicar.

const CAMPOS_INTERNOS = ["id", "user_id", "share_id", "created_at", "updated_at", "compartilhada_de"];

function limpar(obra) {
  const copia = { ...obra };
  CAMPOS_INTERNOS.forEach((k) => delete copia[k]);
  return copia;
}

export function exportarObras(obras) {
  if (!obras.length) throw new Error("Nada para exportar ainda.");
  const backup = {
    app: "Minha Estante",
    versao: 1,
    exportado_em: new Date().toISOString(),
    total: obras.length,
    obras: obras.map(limpar),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `minha-estante-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  localStorage.setItem("achv:backup", "1");   // conquista "Precavido"
  return obras.length;
}

// Lê o arquivo e insere só o que ainda não existe (compara pelo nome).
export async function importarObras(file, obrasAtuais, userId) {
  const dados = JSON.parse(await file.text());
  const lista = Array.isArray(dados) ? dados : dados.obras;
  if (!Array.isArray(lista) || !lista.length) throw new Error("Arquivo sem obras válidas.");

  const existentes = new Set(obrasAtuais.map((o) => (o.name || "").toLowerCase().trim()));
  const novas = lista.filter((o) => o.name && !existentes.has(o.name.toLowerCase().trim()));

  const criadas = [];
  for (const o of novas) {
    criadas.push(await estanteService.criarObra({ ...limpar(o), user_id: userId }));
  }
  return criadas;
}
