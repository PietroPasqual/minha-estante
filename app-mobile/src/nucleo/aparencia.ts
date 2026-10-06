import type { NomeDeTema } from "@/design/tokens";

// ---------- a Aparência (Passo 12i, ADR 0045) ----------
// Na web, o tema é uma preferência DO APARELHO (`me-theme`, que a faxina
// da conta não leva): na primeira visita segue o sistema e, depois que a
// pessoa troca, fica o que ela escolheu — só "claro" ou "escuro". No
// celular a escolha mais comum é a terceira, "seguir o sistema" (o modo
// escuro que liga ao anoitecer), e por isso o app oferece as três, com
// "do sistema" como padrão.
export const ESCOLHAS_DE_TEMA = ["sistema", "claro", "escuro"] as const;

export type EscolhaDeTema = (typeof ESCOLHAS_DE_TEMA)[number];

export const ESCOLHA_PADRAO: EscolhaDeTema = "sistema";

// O que veio guardado pode vir de uma versão futura, ou estragado: o que
// não é uma das três vale o padrão.
export const escolhaDeTema = (valor: unknown): EscolhaDeTema =>
  (ESCOLHAS_DE_TEMA as readonly unknown[]).includes(valor)
    ? (valor as EscolhaDeTema)
    : ESCOLHA_PADRAO;

// O tema que a tela desenha: a escolha, ou o do sistema quando a escolha é
// segui-lo. Sistema sem resposta (alguns Android antigos) é claro.
export function temaDe(escolha: EscolhaDeTema, doSistema: string | null | undefined): NomeDeTema {
  if (escolha === "claro") return "claro";
  if (escolha === "escuro") return "escuro";
  return doSistema === "dark" ? "escuro" : "claro";
}

// O que se diz ao sistema, para o que ele desenha (alertas, teclado,
// seletores) acompanhar o app: "unspecified" devolve a decisão a ele.
export const esquemaNativo = (escolha: EscolhaDeTema): "light" | "dark" | "unspecified" =>
  escolha === "claro" ? "light" : escolha === "escuro" ? "dark" : "unspecified";

export const ROTULOS_DE_TEMA: Record<EscolhaDeTema, { titulo: string; dica: string }> = {
  sistema: { titulo: "Do sistema", dica: "Segue o modo claro ou escuro do celular." },
  claro: { titulo: "Claro", dica: "Sempre claro, mesmo com o celular no modo escuro." },
  escuro: { titulo: "Escuro", dica: "Sempre escuro, mesmo com o celular no modo claro." },
};
