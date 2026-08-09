import * as estanteService from "./estanteService";
import { baixarArquivo } from "../lib/navegador";
import { escrever } from "../lib/armazenamento";

// ---------- Camada de serviço: Backup ----------
// Exporta as obras num JSON e importa de volta sem duplicar.

const CAMPOS_INTERNOS = [
  "id",
  "user_id",
  "share_id",
  "created_at",
  "updated_at",
  "compartilhada_de",
];

function limpar(obra) {
  const copia = { ...obra };
  CAMPOS_INTERNOS.forEach((k) => delete copia[k]);
  return copia;
}

export function exportarObras(obras) {
  if (!obras.length) throw new Error("Nada para exportar ainda.");
  const backup = {
    // O nome mudou de "Minha Estante" para "Estanty", e trocar aqui é
    // seguro porque a LEITURA nunca conferiu este campo: o `importarObras`
    // abaixo procura `dados.obras` e ignora o resto. Arquivo exportado
    // com o nome antigo continua entrando sem nenhum tratamento especial.
    app: "Estanty",
    versao: 1,
    exportado_em: new Date().toISOString(),
    total: obras.length,
    obras: obras.map(limpar),
  };
  const nome = `estanty-${new Date().toISOString().slice(0, 10)}.json`;
  const ok = baixarArquivo(JSON.stringify(backup, null, 2), nome);
  if (!ok) throw new Error("O navegador bloqueou o download. Tente por outro navegador.");

  escrever("achv:backup", "1"); // conquista "Precavido"
  return obras.length;
}

// Lê o arquivo e insere só o que ainda não existe (compara pelo nome).
export async function importarObras(file, obrasAtuais, userId) {
  const dados = JSON.parse(await file.text());
  const lista = Array.isArray(dados) ? dados : dados.obras;
  if (!Array.isArray(lista) || !lista.length) throw new Error("Arquivo sem obras válidas.");

  const existentes = new Set(obrasAtuais.map((o) => (o.name || "").toLowerCase().trim()));
  const novas = lista.filter((o) => o.name && !existentes.has(o.name.toLowerCase().trim()));

  // Em blocos: uma de cada vez deixava a importação de um backup grande
  // lentíssima (100 obras = 100 esperas), e todas de uma vez sobrecarrega
  // o banco. Dez por vez é um meio-termo confortável.
  const criadas = [];
  const BLOCO = 10;
  for (let i = 0; i < novas.length; i += BLOCO) {
    const parte = novas.slice(i, i + BLOCO);
    const feitas = await Promise.all(
      parte.map((o) =>
        estanteService.criarObra({ ...limpar(o), user_id: userId }).catch(() => null)
      ) // uma que falhe não derruba a importação toda
    );
    criadas.push(...feitas.filter(Boolean));
  }
  return criadas;
}
