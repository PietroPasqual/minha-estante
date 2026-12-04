import { banco, esquecerConexao } from "@/dados/banco";
import { aberturasDaConexao } from "@/dados/conexao";
import { esquecerBanco, local } from "@/dados/local";

// ---------- a conexão é aberta UMA vez, mesmo com todos pedindo juntos (ADR 0063) ----------
// No Android, cada `openDatabaseAsync` devolve um embrulho JS novo da mesma
// conexão nativa, e o embrulho que fica órfão FECHA a conexão quando o
// coletor de lixo o recolhe. Aqui a abertura demora (como no aparelho) e
// cada chamada devolve um objeto diferente — o que o expo-sqlite faz.
const mockAberturas: { resolver: () => void }[] = [];
const mockConexoes: { execAsync: jest.Mock }[] = [];
let mockFalharAProxima = false;

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: () =>
    new Promise((pronto, falhou) => {
      mockAberturas.push({
        resolver: () => {
          if (mockFalharAProxima) {
            mockFalharAProxima = false;
            falhou(new Error("unable to open database file"));
            return;
          }
          const conexao = {
            execAsync: jest.fn(async () => undefined),
            runAsync: jest.fn(async () => undefined),
            getAllAsync: jest.fn(async () => [{ id: "o1" }]),
            getFirstAsync: jest.fn(async () => ({ valor: "v" })),
            isInTransactionSync: () => false,
            withTransactionAsync: async (tarefa: () => Promise<void>) => tarefa(),
          };
          mockConexoes.push(conexao);
          pronto(conexao);
        },
      });
    }),
}));
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: jest.fn(), erro: jest.fn(), info: jest.fn() },
}));

// A abertura de número `i`, que o teste resolve na hora que quer.
const abertura = (i: number) => {
  const pedida = mockAberturas[i];
  if (!pedida) throw new Error(`a abertura ${i} não foi pedida`);
  return pedida;
};
const conexao = (i: number) => {
  const aberta = mockConexoes[i];
  if (!aberta) throw new Error(`a conexão ${i} não foi aberta`);
  return aberta;
};

// Deixa as promessas pendentes andarem até a próxima abertura pedida.
const assentar = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

beforeEach(() => {
  mockAberturas.length = 0;
  mockConexoes.length = 0;
  mockFalharAProxima = false;
  esquecerConexao();
  esquecerBanco();
});

test("leituras, gravações e marcas pedidas juntas na abertura usam UMA abertura só", async () => {
  const pedidos = [
    banco.todas("select * from obras"),
    banco.primeira("select 1"),
    banco.executar("insert into x values (1)"),
    local.ler("tema"),
    local.gravar("tema", "escuro"),
    banco.transacao(async () => banco.todas("select * from fila")),
  ];
  await assentar();
  expect(mockAberturas).toHaveLength(1);
  abertura(0).resolver();
  await Promise.all(pedidos);
  expect(aberturasDaConexao()).toBe(1);
  expect(mockAberturas).toHaveLength(1);
});

test("depois de aberta, ninguém abre de novo", async () => {
  const primeira = banco.todas("select 1");
  await assentar();
  abertura(0).resolver();
  await primeira;
  await Promise.all([banco.todas("select 2"), local.ler("x"), banco.executar("delete from x")]);
  expect(mockAberturas).toHaveLength(1);
});

test("a tabela das marcas é criada uma vez, mesmo com três pedidos juntos", async () => {
  const pedidos = [local.ler("a"), local.ler("b"), local.apagar("c")];
  await assentar();
  abertura(0).resolver();
  await Promise.all(pedidos);
  expect(mockConexoes).toHaveLength(1);
  const criacoes = conexao(0).execAsync.mock.calls.filter(([sql]) =>
    String(sql).includes("create table if not exists marcas")
  );
  expect(criacoes).toHaveLength(1);
});

test("uma abertura que falhou não fica presa: a próxima chamada tenta de novo", async () => {
  mockFalharAProxima = true;
  const primeira = banco.todas("select 1");
  await assentar();
  abertura(0).resolver();
  await expect(primeira).rejects.toThrow("unable to open database file");

  const segunda = local.ler("x");
  await assentar();
  expect(mockAberturas).toHaveLength(2);
  abertura(1).resolver();
  await expect(segunda).resolves.toBe("v");
});
