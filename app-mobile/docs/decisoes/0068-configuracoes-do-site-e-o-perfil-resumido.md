# 0068 — As Configurações por categorias, a conta editável e o Perfil resumido

Data: 2026-12-04
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16n. O dono mandou seis prints do Perfil e pediu:
ajustar o que estava quebrado, trazer as opções de configuração "como o
site, mais limpo", resumir as seções longas "com a opção de aumentar" e
melhorar a tela "Nova obra". Ele escolheu as opções novas (editar nome,
@nick e bio; trocar a senha; sair dos outros aparelhos; reorganizar) e
aprovou subir o teto do orçamento pela regra dele (o medido + 256 KiB).

## As decisões

1. **As Configurações são o índice do site.** As categorias de
   `app-react/src/features/perfil/config/categorias.js` (Sua conta,
   Segurança, Privacidade, Aparência, Seus dados, Sobre), cada uma com a
   frase do que tem dentro, **fechadas ao abrir** e abrindo no lugar
   (`CategoriaDeConfig`, em `componentes/Lista.tsx`). Sua conta mostra
   com que e-mail a pessoa entrou. "Apagar a minha conta" foi para dentro
   de Sua conta; o "Sair da conta" fica solto no pé, porque é a ação que
   se procura. **Notificações não entrou:** o app ainda não manda aviso
   nenhum, e uma categoria vazia seria promessa.
2. **"Sua conta" (`app/editar-conta.tsx`) e "Segurança"
   (`app/seguranca.tsx`)** seguem o `useSalvarConta` do site, numa função
   pura testada sem tela (`recursos/perfil/conta.ts`):
   - o nome não fica vazio, tem até 60 letras e passa pela moderação de
     identidade; a bio vai cortada em 300 (o CHECK `perfis_textos_check`);
   - o @nick é limpo como no site (`limparNick`) e conferido **antes** de
     mexer no login: 3+ letras, moderação e `nick_disponivel`; o 23505 do
     índice único, se alguém pegar o nick no meio, vira a mesma frase;
   - o login primeiro (o nome mora no `display_name` dele, e só é mandado
     quando mudou), a linha de `perfis` depois — `update`, nunca
     `upsert`, como no ADR 0039; se a linha falhar depois do login, a
     frase diz que o nome **já** mudou (`AVISO_PARCIAL`);
   - trocar a senha pede a atual, conferida antes (entrar de novo com
     ela, como o `conferirSenha` do site), com a regra do servidor
     (`problemaNaSenha`) e a confirmação; os campos são limpos depois;
   - "Sair de todos os outros aparelhos" é `signOut({ scope: "others" })`
     com confirmação, e a frase diz "em até uma hora" (os tokens dos
     outros valem até vencer), como no site.
   - **O e-mail não muda pelo app:** a troca confirma por link, e o link
     volta para o site.
     Conferido no banco em 04/12: a RLS "dono pode atualizar seu perfil"
     (`auth.uid() = user_id`), o `UPDATE` de `display_name`, `username` e
     `bio` concedido a `authenticated`, o CHECK dos textos e a
     `nick_disponivel` (security definer). O escopo `conta` de `perfis` lê
     só `display_name`, `username` e `bio`.
3. **O Perfil resumido, com "ver mais" no lugar** (`BotaoVerMais`):
   - o Diário mostra **dois** meses (eram três) e **cinco** linhas por
     mês; "Mais N em outubro de 2026" abre o resto do mês ali mesmo;
   - as Favoritas mostram **seis** (duas fileiras) e "Ver todas (N)";
   - a grade das insígnias liberadas fica atrás de "Escolher insígnias
     (N liberadas)" quando já há escolhidas; sem nenhuma, vem aberta.
4. **Os dois defeitos dos prints:**
   - o "LEITOR desde …" passava da borda do cartão ao lado da moldura:
     agora encolhe e quebra com a coluna;
   - "2. Apaixon ado": os três botões espremiam o nome até partir a
     palavra. A linha da insígnia agora quebra: quando o nome não cabe ao
     lado, os botões descem (em 360 de largura, descem; em 412, cabem).
5. **Nova obra:** "Buscar" cheio, com a lupa e a altura exata do campo;
   capítulo atual e final lado a lado, sob "Progresso" (era uma caixa
   alta para dois números); o tipo e o status em grade de duas colunas;
   as tags com a prévia do que a vírgula separou.
6. **Peças novas compartilhadas:** `componentes/Formulario.tsx` (o campo
   com o rótulo em cima, o botão de ação e a frase do resultado) e o
   `keyboardShouldPersistTaps="handled"` na `Tela`, para o toque no botão
   não ser gasto fechando o teclado.

## Medido nesta execução

- Orçamento (`expo export` + `npm run orcamento`): iOS 5 399 440 bytes,
  Android 6 666 302 — **+30 KiB** nas duas, só JavaScript. Passava o teto
  antigo por 27 KiB; o teto novo, aprovado pelo dono, é o medido + 256 KiB:
  iOS 5 661 000, Android 6 928 000 (`orcamento.json`,
  `por_que_subiu_no_passo_16n`). Nenhuma dependência nova.
- `npm run conferir`: 140 suítes, 3 695 testes. Novos: `conta-servico`
  (23) e `conta-telas-novas` (8); `conta-tela` segue as categorias;
  `perfil-tela` e `perfil-do-site` cobrem os "ver mais".
- Prévia web (360 de largura): as Configurações fechadas e abertas, Sua
  conta com o erro do @nick curto, Segurança, Nova obra e o Perfil
  inteiro; sem erro de página.

## Riscos

- **Conferir a senha é entrar de novo** (como no site): o login devolve
  uma sessão nova da mesma conta, que o cliente troca no cofre.
- O nome da conta vem do login; quem só mudou o nome pelo site antes do
  `display_name` existir no login vê o da linha de `perfis`.
- A troca de senha não passou num aparelho ainda (regra 11).

## Rollback

Reverter o commit do Passo 16n: as Configurações voltam às seções soltas,
as duas telas e o serviço somem, o Perfil volta a mostrar tudo e a Nova
obra volta ao desenho anterior. O teto do orçamento volta ao de 07/10
(e o export não cabe nele sem reverter o código junto).

## Complemento: foco e aviso nos formulários (Fase 3, passo 1, 09/12)

- **O `Campo` mostra o foco.** A borda fica vermelha com a mesma
  espessura (2), então o texto não pula. O rótulo de cima também fica
  vermelho (4,52 sobre o papel no claro e 6,00 no escuro). Os `onFocus` e
  `onBlur` que a tela passar continuam sendo chamados. Vale para as sete
  telas que usam o `Campo`.
- **O `AvisoDoFormulario` virou uma caixa.** Ela tem borda fina e uma
  faixa de 4 à esquerda, e o texto fica em `corpoSemibold`.
  - Erro: faixa e borda vermelhas, fundo `msgMineBg` e texto na tinta,
    com o papel `alert`. A proposta pedia o texto vermelho, mas vermelho
    sobre `msgMineBg` fica abaixo de AA (4,12 no claro e 4,35 no escuro).
  - Salvo: faixa verde, borda `contorno` e fundo `surface2`.
- **Anotação e resenha:**
  - borda vermelha no foco; na resenha, também acima do limite;
  - um exemplo em `muted`: "Onde parou, uma citação, uma teoria…" e "O
    que você achou desta obra?". A proposta incluía "(vai para o seu
    perfil/feed)" no exemplo da resenha. Saiu porque no app a resenha só
    grava (ADR 0029) e porque o exemplo some quando a pessoa digita;
  - o contador fica em `badgeRatingInk` e negrito a partir de 80% (1.600
    caracteres), com 6,41 no claro e 11,43 no escuro;
  - o "Salvar" e a caixa de marcar respondem ao toque. O estado fica numa
    `View` de dentro, e o `Pressable` mantém a altura de 44.

Na prévia web, o Chromium desenha o próprio contorno de foco por cima da
borda. No aparelho esse contorno não existe.

### Testes

- `formulario.test.tsx` (novo): o foco muda a borda e o rótulo sem mudar
  a espessura, e repassa os eventos; o aviso de erro e o de salvo.
- `anotacao-tela.test.tsx`: os exemplos, o foco, o contador aos 80% e
  depois do limite, e o alvo de 44 com o fundo na peça de dentro.

## Complemento: a categoria aberta e o aviso de pendências (Fase 3, passo 6, 10/12)

- **As linhas entre os itens passam a 1**, nos grupos e dentro das
  categorias. A linha entre o cabeçalho e os itens da categoria aberta
  continua com 2.
- **A categoria aberta se destaca:** borda de 2 na tinta e o cabeçalho
  com um tom leve da tinta. As fechadas ficam discretas, com a borda fina
  em `contorno`. O cinza continua sendo só do toque, para aberto não se
  confundir com tocado.
- **O toque do cabeçalho passa para uma `View` de dentro.** O `Pressable`
  mantém a altura de 68, o nome, a dica e o `expanded`.
- **O aviso de pendências tem a seta ›** à direita, fora do leitor de
  tela, e fica levemente transparente sob o dedo. O nome acessível
  ("… Abrir diagnóstico.") não muda.

### Testes

`conta-tela.test.tsx`: a borda da aberta e das fechadas, o tom do
cabeçalho, as linhas finas no grupo e na categoria, e a seta no aviso de
pendências.
