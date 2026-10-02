# 0038 — As conquistas

Data: 2026-10-02
Situação: aceita
Contexto do passo: Passo 12b do prompt mestre ("Perfil, dados e configurações":
conquistas, com número e regras lidos do código)

## O que a produção disse (contagens agregadas, 02/10)

- **20 contas têm amigo aceito** (18 amizades), **5 contas têm 29 obras
  trazidas da estante de um amigo**, e há **1 grupo com 3 membros**: as cinco
  conquistas sociais não são raridade — calculadas só com o aparelho,
  apareceriam trancadas para quem já as tem na web.
- 7 dos 46 perfis escolheram um título que não é "Leitor", e 2 têm
  insígnias. O nível (a `estatisticas_publicas`, com os quatro totais) existe
  e é lido por quem tem conta.

## O recorte

Entrou o fim do `StatsModal` da web: **"Conquistas · 12/43"** e uma linha por
conquista, com o ícone (o cadeado enquanto trancada), o nome, o que ela pede e
a barra do quanto falta — no fim da tela de Estatísticas (ADR 0037).

Ficaram para o 12c, com a tela de Perfil: **o nível** (vem da
`estatisticas_publicas`, que enxerga o histórico inteiro — o aparelho guarda
182 dias, e um nível calculado aqui seria menor que o da web), **o título**
(grava `perfis.titulo`) e **as insígnias** (`perfis.insignias`).

## Decisões

### A lista e as regras vêm da web, por vetor

`gerar-conquistas.mjs` (22 geradores) grava a lista (id, nome, descrição,
emoji, campo e alvo do progresso), o que as regras respondem campo a campo
(cada limiar um abaixo, no alvo e no dobro; cada sim-ou-não ligado) e o que a
estante vira em estatísticas — com o `localStorage` de mentira dando a meta e
as marcas, e o relógio parado.

Na web, cada conquista tem a regra como função e, à parte, o campo e o alvo da
barra; nas 39 numéricas as duas coisas dizem o mesmo ("campo ≥ alvo"), e o
gerador conferiu. No app a tabela diz uma vez só, e gera as duas.

### O que a web lê do navegador, o app recebe pronto

`calcularStats` da web lê a meta e duas marcas do `localStorage`. O do app
recebe tudo num contexto que a tela monta:

- **amigos, grupos e obras trazidas de amigo** (a coluna `compartilhada_de` não
  desce): três contagens só de cabeçalho no servidor, da própria conta — o
  número, e nenhuma linha. As arquivadas não contam, como na web;
- **a meta batida**: o alvo de `metas` (padrão 30, o do banco) contra o que a
  pessoa leu nesta semana, das leituras do aparelho;
- **a maior semana** (Velocista): das oito semanas que a tela já calcula;
- **a Coruja**: das leituras entre 0h e 5h, e uma marca por conta no
  aparelho, para ela não fechar quando a leitura sair da janela de 182 dias
  (o problema que a web resolveu com `achv:coruja`).

As contagens ficam guardadas por conta. Sem rede, a tela usa a última resposta
e diz de quando ("como na última conexão, em 20/09").

### O que a tela não sabe, ela diz que não sabe

Antes de qualquer resposta do servidor, as seis conquistas que dependem dele
ficam **"falta conferir"**, e não trancadas: trancada afirmaria que a pessoa
não tem o que talvez tenha. A "Precavido" (exportar backup) fica **"pela
web"**: o app ainda não exporta, e a marca da web é do navegador.

Uma contagem que vem nula é falha, e não zero — o teste pegou o `Number(null)`
virando "nenhum amigo" antes de o código sair.

### Os ícones são os da web

Os 43 traçados de `IconesConquista.jsx`, convertidos para `react-native-svg`
(que o app já usa) sem mudar um ponto, com o "corpo" a 24% da cor por baixo do
traço. A web trocou os emoji por eles porque 📖, 🏆 e 🐉 são três famílias de
desenho, cada uma de um jeito em cada aparelho; o app segue a escolha. A chave
é o nome, e um teste exige que as 43 tenham desenho.

## Custo

Bundle **+41,6 KiB no iOS (+42.552 bytes) e +41,4 KiB no Android
(+42.390)**, só JavaScript — a lista, as regras e os 43 ícones: iOS 4.892.092
bytes, Android 6.159.133, medido numa cópia limpa. **Folga de 214 KiB nas
duas**, no teto que o dono decidiu em 02/10. Nenhuma dependência nova.

## Mutações

Trinta e cinco mutantes no núcleo, nas contagens, na ligação com o Supabase,
na tela, na seção e na faxina da conta. Na primeira rodada, 31 pegos e 4
escaparam, e os quatro viraram caso:

- dias de estante com fração acima de meio dia (30 dias e 18 horas são 30)
  e a meta exatamente no alvo (batida), no vetor;
- uma marca da Coruja que não é "1" (não abre), no teste das contagens;
- o ícone da feita contra o cadeado das outras, na tela — e o número de
  cadeados amarrado ao placar.

Ao conferir quais conquistas uma estante de uma obra abria, **um defeito
real**: obra sem data de criação (possível no aparelho, em linha antiga)
virava "criada em 1970" e abria "Um mês de estante" e "Um ano juntos". Saiu
com guarda e teste, e o mutante da guarda entrou na segunda rodada: **5 de
5**.

## Decisões pendentes

- **O backup no app** ("Dados e backup", Passo 12): sem ele, a "Precavido"
  fica "pela web" para sempre.
- O nível, o título e as insígnias (12c), e a tela de Perfil que os mostra.

## Riscos

- **Nada disto rodou num aparelho.** 43 linhas com SVG no fim de uma tela
  que já tem o mapa de 182 quadrados: num Android fraco, só medindo.
- As contagens dependem da RLS de `amizades`, `grupo_membros` e `obras`
  (conferida em produção) e de `count` de cabeçalho; os testes usam dublê.
