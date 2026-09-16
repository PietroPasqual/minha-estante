import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

// ---------- por que este arquivo existe ----------
// O `--red` fazia três trabalhos: identidade (barra de progresso,
// sequência, mapa de calor, anel de foco), status ("Lendo", atrasado) e
// perigo (apagar conta, erro de login). Quando a cor escolhida no perfil
// virou o acento do app, só a identidade saiu para o `--acento` — os
// outros dois ficaram.
//
// Nada no CSS lembra disso. A regra do status "Lendo" e a da barra de
// progresso são duas linhas parecidas em arquivos diferentes, e quem
// abrir o arquivo daqui a três meses vendo `var(--red)` no meio de
// `var(--acento)` vai achar que é sobra de uma troca inacabada. Não é:
// é a fronteira.
//
// O que se perde ao apagá-la, concretamente: quem escolher Floresta
// passa a ver o botão de apagar conta em verde, e o chip "Lendo" verde
// igual ao `.badge.uptodate` que já é verde. O app deixa de dizer a
// verdade sobre o que as cores significam — e nenhum outro teste pega
// isso, porque todos continuam verdes.

const FOLHAS = [
  "src/styles/index.css",
  "src/features/alta/alta.css",
  "src/features/estante/estante.css",
  "src/features/estante/historico.css",
  "src/features/perfil/perfil.css",
  "src/features/sessao/sessao.css",
  "src/features/social/social.css",
];

const regras = FOLHAS.flatMap((f) =>
  analisarCss(readFileSync(resolve(process.cwd(), f), "utf8")).map((r) => ({ ...r, folha: f })),
);

// ---------- o status de leitura ----------
// Vermelho aqui quer dizer "Lendo" (ou "atrasado"), e o par dele é o
// verde do `st-finalizado`. Trocar um sem o outro faz os dois status
// caírem na mesma cor para quem escolher um verde.
const STATUS = [
  ".badge.behind",
  ".card.st-lendo::before",
  ".chip.on.c-lendo",
  ".lc-status.lendo",
  ".perfil-bar-seg.vermelho",
  ".perfil-dot.vermelho",
  ".status-select.lendo",
  ".status-static.lendo",
  '.tab.active[data-tab="lendo"]',
  ".tile.st-lendo::before",
  ".trilha-disputa.atras",
];

// ---------- perigo e erro ----------
// Vermelho aqui é o aviso universal, e ele não pertence a quem escolheu
// a cor: um botão de apagar conta pintado de Jade continua apagando a
// conta, só que sem avisar.
const PERIGO = [
  ".apagar-conta",
  ".apagar-conta-erro",
  ".apoio-girar.confirmando",
  ".auth-aviso.err",
  ".auth-aviso.err::before",
  '.auth-card input[aria-invalid="true"]',
  ".auth-msg.err",
  ".auth-msg.err::before",
  ".aviso-config",
  ".backup-falhas",
  ".btn-sair-perfil",
  ".con-btn.no",
  ".con-btn.perigo",
  ".config-tab .btn-sair-perfil",
  ".crop-erro",
  ".denuncia-erro",
  ".field input.campo-invalido",
  ".field textarea.campo-invalido",
  ".field-error",
  ".icon-btn.danger.confirm",
  ".import-erro",
  ".menu-lista button.danger",
  ".perfil-desfazer.confirmando",
  ".perfil-desfazer:hover",
  ".pv-dispensar:hover",
  ".rail-conta-menu button.sair",
  ".sessao-painel-acoes button.danger",
];

const SEMANTICOS = [...STATUS, ...PERIGO];

const corpoDe = (sel) =>
  regras
    .filter((r) => r.sel === sel)
    .map((r) => r.corpo.replace(/\/\*[\s\S]*?\*\//g, " "))
    .join("\n");

describe("o vermelho semântico não é do acento de ninguém", () => {
  it.each(SEMANTICOS)("%s continua em var(--red)", (sel) => {
    const corpo = corpoDe(sel);
    expect(corpo, `${sel} sumiu do CSS — se foi renomeado, renomeie aqui também`).not.toBe("");
    expect(corpo, `${sel} é status ou perigo: a cor não pode ser a que a pessoa escolheu`).toMatch(
      /var\(--red(-rgb)?\)|rgba\(226/,
    );
    expect(corpo, `${sel} virou --acento e deixou de significar o que significava`).not.toMatch(
      /var\(--acento/,
    );
  });
});

// ---------- a varredura, para o que ainda não existe ----------
// A lista acima trava o que existe hoje. Esta parte pega a regra NOVA
// que alguém escrever amanhã: um `.algo-erro` pintado de `--acento`
// entra aqui sem ninguém precisar lembrar de atualizar lista nenhuma.
//
// As exceções são nomeadas uma a uma, e cada uma tem motivo — nome
// parecido não é significado parecido.
const CHEIRO = /danger|perigo|\berro?\b|-erro|\.err\b|invalido|falhas|behind|atras|lendo|\bsair\b/i;

const EXCECOES = new Map([
  // "Sair" aqui é terminar a sessão de leitura, que é a AÇÃO PRINCIPAL
  // da tela — o próprio CSS diz "um acento por tela, e é este", com a
  // receita do `.add-btn`. Não é o "sair da conta" dos outros dois.
  [".sessao-sair", "é a ação principal da sessão, não uma saída de conta"],
]);

describe("nenhuma regra nova de perigo ou status cai no acento", () => {
  it("varredura por nome de seletor", () => {
    const suspeitas = regras
      .filter((r) => CHEIRO.test(r.sel) && !EXCECOES.has(r.sel))
      .filter((r) => /var\(--acento/.test(r.corpo.replace(/\/\*[\s\S]*?\*\//g, " ")))
      .map((r) => `${r.folha}  ${r.sel}`);

    expect(
      suspeitas,
      "seletor com cara de perigo/status usando --acento. Se ele for mesmo " +
        "identidade, acrescente-o a EXCECOES com o motivo:\n" +
        suspeitas.join("\n"),
    ).toEqual([]);
  });
});

// ---------- ninguém escreve a tinta do acento na mão ----------
// Seis regras do perfil tinham `color: #fff` cravado em cima de
// `background: var(--red)`. Enquanto o acento era só o vermelho isso já
// era um defeito no tema escuro — o próprio index.css registra a
// medição, 3.09 de branco sobre `#FF5A47`. Com a cor escolhida pela
// pessoa ele vira doze defeitos: a foto do tema escuro mostrou "PERFIL"
// em branco sobre o rosa do Ameixa, ilegível.
//
// A tinta certa é `--sobre-acento`, que inverte com o tema, e o
// paleta-do-perfil.test.js mede as 24 combinações dele com a paleta.
// Este teste só garante que ninguém volte a escrever a cor na mão —
// porque quem escreve não passa por aquela medição.
describe("texto em cima do acento vem do token", () => {
  it("nenhuma regra mistura fundo de acento com tinta literal", () => {
    const literais = regras
      .filter((r) => {
        const corpo = r.corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
        return (
          /background(-color)?:[^;]*var\(--acento\)/.test(corpo) &&
          /color:\s*(#[0-9a-f]{3,8}|white|black)\s*[;}]/i.test(corpo)
        );
      })
      .map((r) => `${r.folha}  ${r.sel}`);

    expect(
      literais,
      "fundo de acento com cor de texto escrita à mão — use var(--sobre-acento):\n" +
        literais.join("\n"),
    ).toEqual([]);
  });
});
