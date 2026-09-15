import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";

// ---------- Regras de código ----------
// Flat config (ESLint 9). O projeto passou 900 testes sem lint nenhum,
// então este arquivo não está aqui para consertar estilo — está para
// pegar as três classes de erro que teste não pega:
//
//   1. dependência faltando num useEffect/useMemo (react-hooks)
//   2. componente que quebra o hot reload (react-refresh)
//   3. acessibilidade: botão sem nome, imagem sem alt, tecla sem foco
//
// O que NÃO está aqui, de propósito: regra de formatação. Isso é do
// Prettier, e misturar os dois dá briga de configuração sem ganho.

export default [
  { ignores: ["dist/**", "node_modules/**", "coverage/**"] },

  js.configs.recommended,
  jsxA11y.flatConfigs.recommended,

  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.browser, ...globals.es2021 },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      react,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,

      // UMA regra só do eslint-plugin-react, e é por necessidade, não
      // por gosto: sem ela o `no-unused-vars` não enxerga uso dentro de
      // JSX e acusa 189 falsos positivos — `Suspense`, `Toast`,
      // `ErrorBoundary`, todo componente importado. Nenhuma outra regra
      // do plugin entra; as opiniões dele sobre estilo não interessam.
      "react/jsx-uses-vars": "error",
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],

      // ---------- Duas regras que a suíte recomendada liga e este app
      //            desliga, com motivo ----------

      // `autofocus` é ruim quando a PÁGINA carrega e rouba o teclado de
      // quem estava lendo. Os cinco casos aqui são outros: modal que
      // acabou de abrir (nova obra, recuperar senha, novo grupo, meta) e
      // o campo de capítulo que aparece ao tocar no número. Em todos,
      // focar é o que a pessoa quer — e no celular evita um toque a mais
      // para abrir o teclado. Desligar é mais honesto do que espalhar
      // cinco `eslint-disable` dizendo a mesma coisa.
      "jsx-a11y/no-autofocus": "off",

      // AVISO, e não erro, porque é dívida reconhecida e não engano.
      // Seis efeitos chamam `setEstado(true)` na primeira linha — o
      // padrão "mostrar carregando ao trocar de amigo/obra". A regra
      // está certa: isso força uma renderização a mais. Consertar de
      // verdade é derivar o estado da chave que mudou, o que significa
      // reescrever cinco componentes (EstanteAmigo, PerfilAmigo,
      // Conversa, RoletaModal, o hook useSalvarConta e o useSugestoes).
      // Isso é tarefa própria, não efeito colateral de instalar o lint.
      "react-hooks/set-state-in-effect": "warn",

      // O app usa o console DE PROPÓSITO para diagnosticar configuração
      // faltando (`AvisoConfig`) e para o relator de erros. Aviso, não
      // erro: apagar esses oito seria perder o único sinal que existe
      // quando o .env não está preenchido em produção.
      "no-console": ["warn", { allow: ["warn", "error"] }],

      // `catch (e) {}` vazio é padrão consciente aqui: várias ações
      // decidem seguir sem a parte que falhou (o histórico não pode
      // impedir a gravação do capítulo). O comentário dentro do bloco
      // explica cada caso.
      "no-empty": ["error", { allowEmptyCatch: true }],

      // Variável de erro capturada e não usada é o caso acima; o resto
      // continua sendo erro.
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          caughtErrors: "none",
          varsIgnorePattern: "^_",
          // `const { releituras, ...semContagem } = mudanca` é omissão de
          // propósito: o campo é tirado justamente para NÃO ir ao banco
          // que não o conhece. Acusar isso seria acusar o padrão certo.
          ignoreRestSiblings: true,
        },
      ],
    },
  },

  // ---------- Testes ----------
  // Vitest injeta describe/it/expect por globals, e os testes usam
  // `document`, `localStorage` e afins do jsdom.
  {
    files: ["**/*.test.{js,jsx}", "**/__tests__/**/*.{js,jsx}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...globals.vitest },
    },
    rules: {
      // teste monta componente e chama hook fora de componente o tempo
      // todo; a regra não se aplica
      "react-hooks/rules-of-hooks": "off",
      "react-refresh/only-export-components": "off",
      "no-console": "off",
    },
  },

  // ---------- Plugins de build ----------
  // Rodam no Node, durante o build, e não no navegador: usam `Buffer`,
  // `process` e afins. O resto da configuração assume o navegador.
  {
    files: ["plugins/**/*.js"],
    languageOptions: { globals: { ...globals.node } },
    // Mesma dispensa do bloco de `scripts/**` logo abaixo, e pelo mesmo
    // motivo: um plugin de build escreve na saída porque é ASSIM que ele
    // relata o que fez — a linha "csp-por-hash: 4 blocos embutidos" é o
    // produto dele, não resto de depuração. O bloco já dizia "mesmo caso
    // dos plugins" e a dispensa tinha ficado só no outro; ninguém viu
    // porque esta pasta nunca passou pelo lint.
    rules: { "no-console": "off" },
  },

  // ---------- Scripts de linha de comando ----------
  // Rodam no Node, chamados pelo `package.json` e pelo CI: `process` e
  // `console` são deles, não do navegador. Mesmo caso dos plugins.
  //
  // `no-console` desligado aqui, e só aqui: no app um `console.log`
  // esquecido é lixo que chega ao navegador de quem usa, mas um script de
  // linha de comando existe PARA escrever na saída — o relatório do
  // tamanho do bundle é o produto dele, não um resto de depuração.
  {
    files: ["scripts/**/*.js"],
    languageOptions: { globals: { ...globals.node } },
    rules: { "no-console": "off" },
  },

  // ---------- Pages Functions (borda da Cloudflare) ----------
  // Rodam num "worker", que não é o navegador nem o Node: tem `fetch`,
  // `Request`/`Response` e `HTMLRewriter`, este último exclusivo da
  // Cloudflare — não existe em `globals` nenhum e por isso vai à mão.
  {
    files: ["functions/**/*.js"],
    languageOptions: {
      globals: { ...globals.worker, HTMLRewriter: "readonly" },
    },
  },

  // ---------- Edge Functions (Deno) ----------
  // Rodam no servidor, não no navegador: `Deno` é global e não existe
  // `window`. Ficam fora do resto por isso.
  {
    files: ["../supabase/functions/**/*.ts"],
    languageOptions: { globals: { Deno: "readonly", ...globals.node } },
  },
];
