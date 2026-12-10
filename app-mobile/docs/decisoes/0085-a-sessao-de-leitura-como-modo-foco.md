# 0085 — A sessão de leitura como modo foco

Data: 2026-12-09
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: "Evolução da sessão de leitura (Web e Mobile)", Etapa 3
Muda: ADR 0024 (a tela do Ler), ADR 0049 (os testes da aba Ler) e, só
no Ler, ADR 0058/0062/0064 (o +1 do cartão da sessão é vermelho)

## O pedido

A sessão aberta no Ler era uma pilha de blocos: o cronômetro em dois
painéis, as preferências no meio da tela, a obra num cartão comum e um
bloco "Ao terminar" no fim. Para quem está lendo, a tela precisa dizer
três coisas de longe: em que estado a sessão está, há quanto tempo, e
onde a leitura parou. O resto fica a um toque.

## O que mudou

- **O topo em uma linha** (`CabecalhoDaSessao`): o selo `● LENDO`
  (`PAUSADO`, `INTERVALO`; "Vendo" para filme e série), o relógio da
  sessão e a engrenagem de 44×44, "Preferências da sessão". O relógio
  só anda enquanto a sessão está lendo, o mesmo tempo que a Pilha
  mostra (`relogioDaSessao`); pausado, ele fica apagado.
- **As preferências saíram da tela.** Tocar som, Vibrar e Manter a tela
  acesa ficam numa folha que a engrenagem abre (`FolhaDePreferencias`).
  São coisas que se ajustam uma vez, não a cada sessão.
- **O cartão da leitura** (`CartaoDaLeitura`): a faixa de 8 no tom do
  status, a capa de 52×76, o nome na Anton em até duas linhas,
  `Manhwa · 29 de 340`, o "Trocar" compacto no canto, a barra fina do
  progresso. Embaixo, os controles: `−1`, o número (toque para digitar
  onde parou), `+1` e o salto (`+5`; `+10` em livro e filme). No pé, o
  ritmo da sessão, a meta da sessão e dois chips: `Abrir em <site> ↗`
  (abre o link da obra) e `Anotar` (a anotação pública da obra, salva
  pelo mesmo `mudarNota` do detalhe).
- **A meta da sessão**: pílulas `+3`, `+5`, `+10`, a contagem e a barra.
  Quando a meta é batida, o aparelho vibra uma vez (`impactAsync`
  médio), o leitor de tela anuncia, e aparece "Meta da sessão batida ✓".
  A vibração só vem de um capítulo lido agora: ao reabrir uma sessão com
  a meta já batida, a soma dos capítulos chega depois da tela, e a meta
  espera essa soma antes de comparar (`pronta`).
- **Um cartão só de cronômetro**, com `[Foco | Pausa]`. A regra do toque
  é a da web: começar o foco durante o intervalo volta à leitura antes;
  retomar o foco com a sessão pausada retoma a sessão. Quem decide o que
  aparece em cena é `cronometroEmCena` (no núcleo, com vetor).
- **`Pausar sessão` e `Encerrar` lado a lado**, metade cada.
- **O recibo**: encerrar uma sessão com capítulos lidos abre o recibo
  (`ReciboDaSessao`), com a capa, `cap. 29 → cap. 34`, `+5 cap.`, o
  tempo, o ritmo (`≈ 6,2 min/cap`), a barra da semana e a sequência com
  a chama. Os botões: `Concluir sessão`, `Continuar lendo` e, se a obra
  terminou, `Avaliar / Resenhar` (encerra e abre a obra). Sem capítulos
  lidos, continua a confirmação de antes.
- **A mesa (`ListaDaMesa`)** ganhou capas de 32×46.

## Decisões de detalhe

- **"Nesta sessão" continua vindo das leituras**, como antes: a soma das
  leituras da obra desde o começo da sessão. O "de onde" do recibo é o
  capítulo de agora menos essa soma. O núcleo guarda `capituloInicial`,
  mas a soma vale também para sessões abertas antes desta versão.
- **O alvo da semana fica lembrado** (`lembrarAlvo`/`alvoLembrado` em
  `nucleo/resumo.ts`): a Home lê o alvo junto com a história; o recibo
  usa o último lido, ou 30 se nada foi lido ainda. O mesmo
  `esquecerRecargas` limpa os dois (troca de conta).
- **O +1 do cartão da sessão é o carimbo vermelho.** Os ADRs 0058, 0062 e
  0064 tiram o vermelho do +1 porque, numa tela com cinco cartões, ele
  deixava de dizer alguma coisa. No Ler com a sessão aberta há um +1 só,
  e ele é o gesto da tela. Fora do Ler, nada muda.
- **Os chips do pé têm 38 de altura** e 5 de folga em cima e embaixo, a
  regra das telas estreitas (ADR 0082).
- **O número digitado** aceita vírgula, ignora vazio, negativo e o mesmo
  número, e vira um avanço (`novo − atual`), para a leitura entrar na
  história como as outras.

## Testes

- `cronometro-em-cena.test.ts` (novo, com o vetor
  `cronometro-em-cena.json`): o que o cartão do cronômetro mostra em cada
  estado da sessão e dos dois cronômetros.
- `cronometro-tela.test.tsx` (reescrito): o cartão `[Foco | Pausa]`, os
  atalhos de cada modo, a barra, as ações e a folha de preferências.
- `ler-tela.test.tsx` (atualizado): o topo, a engrenagem, o cartão, o
  +1 vermelho, o salto, o número digitado, a meta (com a reabertura sem
  vibrar), o link, a anotação, o recibo e as capas da mesa.
- `resumo.test.ts`: o alvo lembrado.

## O que falta

- O olho do dono no aparelho: a vibração da meta, a folha das
  preferências e o recibo em tela pequena.
