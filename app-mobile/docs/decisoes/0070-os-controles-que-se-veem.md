# 0070 — Os controles que se veem: interruptor, modo da Estante, barras, tema, estrelas e alvos

Data: 2026-12-05
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16t. O dono pediu: "Valida todo aplicativo
mobile e melhorias para a aparência".

## A validação

O app inteiro passou pelo portão numa cópia limpa (`npm ci`), antes de
qualquer mudança: lint sem aviso, Prettier, `tsc`, 142 suítes e 3.740
testes, cobertura de linhas 95,17%. `npm run audit` sem aviso alto fora
das exceções; `expo install --check` sem deriva. Depois, a prévia
(`docs/previa/`) mostrou as telas no escuro e no claro.

A prévia não montava mais: o `montar.sh` escrevia um `metro.config.js`
sem a extensão `.lzma` das molduras (Passo 16m), e o export para a web
parava em `anel.svg.lzma`. A linha foi acrescentada.

## O que a prévia mostrou, e o que mudou

1. **O interruptor desligado não aparecia.** Três telas, três desenhos:
   o Ler e a estante pública com o trilho na `surface2` e a bolinha no
   papel; a Privacidade com o trilho na `linha` e a bolinha do sistema.
   No claro, o trilho é quase o papel; no escuro, a bolinha é o fundo —
   cerca de 1,1:1. Agora há um componente só, `Interruptor`, com as
   cores do `.interruptor` do site: desligado, o trilho na `contorno` e
   a bolinha na tinta; ligado, o trilho no vermelho (ligado é estado, a
   regra do ADR 0058) e a bolinha na `sobreRed`. O `contraste.test`
   mede trilho sobre papel e cartão e bolinha sobre trilho, 3:1 nos dois
   estados e nos dois temas (WCAG 1.4.11).
2. **O modo aberto da Estante (Lista, Grade, Lombadas) quase não se
   distinguia:** a marca era a `surface2` dentro da `surface`. Agora é o
   `.seg-marca` do site: a tinta, com o ícone no papel.
3. **As barras comuns dos gráficos sumiam** ("Como você dá nota" parecia
   ter só números soltos): `surface2` com a borda na `linha`. Agora são o
   `.bar` do site — a superfície com a borda na tinta —, e o destaque
   segue vermelho. A borda continua fina (1), como o ADR 0066 decidiu.
4. **A escolha do tema era dita só pela cor da borda**, e o tom do
   vermelho na superfície escura mal se via. Cada opção ganhou o círculo
   do rádio, com o ponto vermelho na marcada. É desenho: o leitor de tela
   já ouve "marcado" pelo `accessibilityState`, e o círculo fica
   escondido dele.

## O que a prévia não prova

O `react-native-web` ignora `thumbColor` no interruptor ligado e pinta a
bolinha no verde-azulado dele; o Android e o iOS usam a cor dada. A
bolinha na tinta, desligada, é a do site, e não a branca do iOS: no
aparelho, conferir se ela não parece estranha ao lado dos interruptores
do sistema.

## Medido nesta execução

- `npm run conferir`: 143 suítes, 3.752 testes, linhas 95,17%.
- Orçamento: iOS 5 483 095 bytes, Android 6 750 016 bytes; folga de
  174 KiB nas duas (era 175).
- Prévia web: Ler, Estante, Estatísticas, Aparência, estante pública e
  Privacidade, no escuro e no claro.

## A segunda rodada: a varredura de todas as rotas

O dono pediu "Valida mais". Além do portão, rodaram:

- **`npm run vetores`:** 27 geradores, 27 vetores, sem deriva contra a
  web (com o `app-react` instalado do zero). A `main` não tinha andado.
- **O manifesto do Android de verdade** (`expo prebuild` numa cópia fora
  do repositório, lida e apagada): o app declara só `INTERNET` e
  `VIBRATE`; as três indesejadas saem com `tools:node="remove"`. O aviso
  do `expo-system-ui` é o do ADR 0055, e segue com o dono.
- **Uma varredura da prévia** (script de rascunho, fora do repositório):
  as 23 rotas, nos dois temas, a 412 e a 360 pontos (um celular
  pequeno), procurando erro de página, conteúdo vazando da largura, texto
  cortado e alvo de toque menor que 44. **Zero erros de página e nada
  vazando**, nas 92 combinações.

Os alvos que a prévia mede pequenos foram conferidos no código, porque a
web ignora o `hitSlop`: os chips de gênero, o "Ver tudo", o "Trocar" e o
link do detalhe já têm folga; os links "Termos de uso" e "Política de
privacidade" da Entrar estão dentro de uma frase, que a WCAG 2.5.8 isenta;
o interruptor nativo tem o alvo do sistema. Os que eram de verdade:

5. **As meias-estrelas da nota tinham 15 de largura** — menos que o
   mínimo de 24 da WCAG 2.5.8, e dar nota ímpar pedia mira (o site passou
   pelo mesmo e foi a 44 e a 52). Agora cada estrela tem 48, e cada
   metade, 24 por 48. E a estrela é a do site (`IconeEstrela`, a do
   favorito): a apagada era o "★" na `linha` (a tinta a 16%), e sem nota
   as cinco quase não se viam.
6. **Lista, Grade e Lombadas tinham 38 de altura**: a folga vai até a
   borda da trilha, 48. O **recolher** dos cartões do Perfil (40) ganhou 4
   de folga em volta; as **abas Perfil e Configurações** (40), 4 em cima
   e embaixo. **Arquivar e Apagar** (43) ganharam o piso do controle, 48.
7. **A 360, "17 obras" virava "17 ob…"** na Estante: a contagem pode ir a
   duas linhas. E no Personalizar a dica de uma moldura trancada tinha
   limite de 3 linhas, que cortava justo o progresso ("(1792/2500)"): o
   limite saiu.

Depois: `npm run conferir` com 144 suítes e 3.759 testes; a varredura
de novo, sem os cortes; orçamento com 174 KiB de folga.

## Rollback

Reverter o commit do passo. Nenhuma mudança de banco, de dependência ou
de permissão.
