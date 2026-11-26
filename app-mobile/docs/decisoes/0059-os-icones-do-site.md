# 0059 — Os ícones do site

Data: 2026-10-07
Situação: aceita
Contexto do passo: Passo 16d, o pedido do dono depois das prévias do Passo
16c (ADR 0058)

## O que o dono pediu

"Pode melhorar os ícones em geral, porque alguns estão usando ícones
padrões. Seria possível utilizar os ícones criados para o site?"

## O que era "padrão"

O app já desenhava parte dos ícones com os traços do `Icons.jsx` da web.
O que sobrava era de três tipos:

1. **Emojis do sistema fazendo papel de ícone.** Eles mudam de desenho em
   cada celular e não seguem a cor do tema. O site já tinha trocado todos
   por desenho próprio:
   - 📚📺🎭🌸🎬📖 nos tipos de obra: nos chips de Nova obra, Editar,
     Filtros e Recomendadas, no detalhe e na prévia da importação;
   - 🔥 na sequência da Pilha;
   - 🔎 nos botões de busca do Editar;
   - ✎ no "Editar a obra";
   - "›" de texto nas setas da Conta e da Pilha.
2. **Ícones desenhados no app, diferentes dos do site:** a pessoa do topo,
   o "voltar", a grade, a etiqueta dos filtros, o "selecionar", a estrela
   e as pessoas (sem o quarto traço).
3. **Telas sem ícone onde o site tem:** as linhas da Conta (as
   Configurações da web têm um por linha), a meta da semana (o alvo e o
   troféu) e o link das Estatísticas (o gráfico).

## A decisão

**Os desenhos são os do `Icons.jsx`, traço por traço:** o mesmo `viewBox`
de 24, o traço de 2,2 com as pontas redondas e o mesmo `d` de cada
caminho. **Um teste compara a geometria** (`icones-do-site.test.tsx`): se o
site redesenhar um ícone, o teste do app avisa.

Os poucos que o site não tem seguem a mesma regra de traço:

- a casa;
- a lista;
- as lombadas;
- o "+".

### Onde entrou cada um

| lugar | antes | agora (o do site) |
| --- | --- | --- |
| tipo da obra (chips, detalhe, selo do cartão, mesa da Pilha, importação) | 📚📺🎭🌸🎬📖 | livro, TV, máscara, flor, claquete, livro aberto (`IconeTipo`) |
| sequência da Pilha | 🔥 num selo dourado | a chama: acesa (núcleo dourado) ou só o contorno |
| meta da semana | — | o alvo; batida, o troféu |
| "Ver estatísticas" | — | o gráfico |
| linhas da Conta | só texto e "›" | pessoa, olho, cadeado, compartilhar, baixar, caixa, brilho, guia, e a ponta de seta |
| Sair / Apagar | só texto | a porta com a seta; a lixeira |
| "Editar a obra" | ✎ | o lápis |
| busca do Editar | 🔎 | a lupa |
| "Ver tudo" da Pilha | › | a ponta de seta |

### A barra de baixo

- **A Estante é o livro fechado e o Ler é o livro aberto**, como já
  eram.
- **A Descobrir virou o globo:** é o "For you" da `.bottom-nav` do site,
  a mesma seção.
- **A Pilha era a pasta, e virou a casa.** No site, a pasta quer dizer
  PASTA (as obras da mesma série juntas), e a Pilha é o início do app: a
  mesma casa do botão "Início" do topo leva a ela.

### O que continua em texto, como no site

O site mantém estes em texto, e o app também:

- "↻ Trocar";
- a ★ das notas;
- o "↺" da releitura;
- o "🏁 Chegou ao fim" do aviso;
- os ✓ e ✕.

### A chama

É o `IconChama` da web sem as faíscas e a brasa, que dependem dos degraus
da sequência (marcos que o app ainda não tem):

- **Acesa** (hoje já foi lido): o contorno vermelho, a barriga clara, a
  labareda do meio e o núcleo dourado.
- **Apagada:** só o contorno.

O estado é dito pela **forma**, e não só pela cor, como no site. O selo da
sequência deixou de ser dourado: quem diz "aceso" agora é a chama.

## Os testes

- **`icones-do-site.test.tsx`** (novo):
  - os 29 pares de ícones com a geometria do site (caminhos, círculos,
    linhas e retângulos), mais a estrela e a chama;
  - o ícone de cada tipo, e o mangá para tipo desconhecido;
  - a chama acesa e apagada;
  - **nenhum emoji de sistema fazendo papel de ícone** nas telas e
    componentes, fora dos comentários.
- **`conta-tela.test.tsx`:** cada linha com o ícone dela e a ponta de
  seta, e o nome acessível só o rótulo.
- **`topo-e-abas.test.tsx`:** a casa, o livro, o livro aberto e o globo
  na barra.
- **`pilha-estatisticas.test.tsx`:** a chama acesa com hoje lido, apagada
  sem.
- **`aba-estante.test.tsx`:** o chip "Filme" com a claquete.
- **`desenho-do-site.test.tsx`:** o selo do tipo com o ícone.
- **`detalhe-tela.test.tsx`:** o lápis no "Editar a obra".
- **`editar-tela.test.tsx`:** a lupa no "Buscar volumes".
- Os testes que procuravam o emoji no texto ("🎬 Filme", "✎ Editar a
  obra", "🔎 Buscar…") passaram a procurar o nome.

## Medido

- **Mutações: 18 de 18 pegas**:
  - os ícones da barra;
  - o tipo e o tipo desconhecido;
  - um traço do lápis, um círculo do compartilhar e a seta de voltar;
  - a chama apagada e a labareda do meio;
  - o ícone, o nome acessível e a seta das linhas da Conta;
  - o ícone do chip;
  - a chama da Pilha, e o 🔥 de volta;
  - o selo do tipo, o lápis e a lupa.
- **Testes:** 3.503 (128 arquivos), 44 a mais. O portão (`npm run
  conferir`) passa.
- **Tamanho: +9,4 KiB** (iOS 5.123.292 bytes, Android 6.390.000). Folga
  de 243 KiB nos dois.

## Riscos

- **Nada disto foi visto num aparelho.** O SVG é o mesmo que o app já
  desenha nos outros ícones, então o risco é o tamanho em telas pequenas.
- **A chama não tem os degraus da web** (a cor muda com a sequência, e as
  faíscas aparecem nos marcos). Fica para quando o app tiver os marcos.
