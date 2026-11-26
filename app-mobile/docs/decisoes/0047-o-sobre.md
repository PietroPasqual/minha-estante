# 0047 — O "Sobre"

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 12k do prompt mestre ("Sobre (versão, Termos,
Privacidade, suporte)"), e o aceite do Passo 5 ("o revisor consegue … achar
Termos, Privacidade e suporte")

## O que existia

- **A web** não tem tela "Sobre". Os documentos são páginas estáticas do
  site (`app-react/public/termos.html`, `privacidade.html` e
  `suporte.html`), ainda com **15 marcadores PREENCHER** de conteúdo do
  dono: razão social, idade mínima, prazos, e-mail.
- **O app** citava "os termos e a política de privacidade em
  estanty.com.br" numa frase da tela de entrar, **sem link**. Só o suporte
  tinha link, no passo de problemas da exclusão da conta.
- **Nenhuma das duas** diz de onde vêm os dados do catálogo. Os termos da
  API do TMDB pedem um aviso na tela de créditos ou "sobre".

## O recorte

- Uma tela **Sobre** (`app/sobre.tsx`), aberta pela Conta numa seção
  própria. Ela mostra:
  - a versão;
  - os três documentos, com link;
  - de onde vêm os dados.
- **A tela de entrar** passa a ligar os dois documentos que a pessoa aceita
  ao criar a conta.

## Decisões

### Os documentos abrem no navegador, com o texto do site

A mesma página serve à web, ao app e à loja, e o texto é do dono. Copiar o
texto para dentro do app criaria duas versões de um documento jurídico.

- **Os endereços** moram em `src/nucleo/sobre.ts`, a partir do `SITE` que o
  compartilhamento já usa: `/termos.html`, `/privacidade.html` e
  `/suporte.html`.
- **Se o navegador não abre,** a tela mostra o endereço (selecionável, para
  copiar) e a falha vai ao registro (regra 5).
- **Na tela de entrar,** a falha também vai ao registro: um `catch` vazio
  seria engolir o erro.

### A versão vem do `app.json`

`Constants.expoConfig.version` (o `expo-constants`, que o `expo-router` já
traz para o bundle). Sem configuração, a tela diz "desconhecida", em vez de
inventar.

### De onde vêm os dados

O texto lista **AniList, MangaDex, MangaUpdates, TMDB e Open Library**: os
serviços que o código do app consulta, conferidos pelos endereços em
`src/`.

Ele também traz o aviso que os termos da API do TMDB pedem: "Este produto
usa a API do TMDB, mas não é endossado nem certificado pelo TMDB."

**O logotipo do TMDB**, que os mesmos termos também pedem, **não entrou**.
É um ativo de marca, com regras de uso, e custaria espaço no pacote; fica
para o dono, com a revisão dos créditos antes da loja.

## Decisões do dono (registradas, não tomadas)

1. **Os 15 marcadores PREENCHER** das páginas: são eles que a tela abre.
2. **Os créditos das fontes antes da loja:** o logotipo do TMDB e os termos
   de uso de cada API (AniList, MangaDex e MangaUpdates têm os seus).

## Custo

Bundle **+5,4 KiB** (iOS +5.508 bytes, Android +5.539): iOS 5.093.262,
Android 6.360.216, numa cópia limpa. **A folga é de 17 KiB nas duas.**

## Mutações

**Catorze mutantes, 14 pegos na primeira rodada.** Eles cobriram:

- os três endereços e a escolha pela chave;
- a lista de fontes e o aviso do TMDB;
- a versão aparada e a versão vazia;
- o aviso que some na próxima tentativa;
- o registro da falha;
- o link certo, e a versão da configuração;
- a entrada na Conta;
- o link da tela de entrar;
- a rota protegida.

## De passagem: os testes instáveis

A cópia limpa deste passo falhou 2 testes que passavam no working tree.
Quatro rodadas com o cache frio acharam o lugar: a tela **Bloqueados** (12j),
onde o indicador de carregamento "não sumia" dentro de 1 s.

**A causa não era a tela.** `expect(elemento).toBeNull()` dentro de um
`waitFor`, quando falha, formata o elemento inteiro com a árvore interna do
React, e isso custa centenas de milissegundos a cada volta da espera.

- **Medido:** 1,2 s esperando o indicador sumir, contra 76 ms esperando as
  linhas aparecerem.
- **Sob carga** (8 execuções em paralelo), o arquivo falhava em 8 de 8.

O ajudante `src/testes/esperar.ts` (`sumiu`) compara com `null` sem
formatar nada, e as **10 esperas** desse tipo em 5 arquivos passam por ele.

- Com a mesma carga, o arquivo passa em 8 de 8.
- Duas rodadas de cópia limpa com cache frio passaram com 3.266 testes.
- Uma falha avulsa no working tree, logo depois, **não se repetiu** em três
  rodadas completas. Não foi identificada.

## Riscos

- **Nada disto rodou num aparelho.**
- **As páginas ainda têm PREENCHER.** Um revisor da loja que abrir os
  Termos hoje vê os marcadores, e isso é do dono.
