# 0036 — A estante pública pela folha do sistema

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9j do prompt mestre ("compartilhamento nativo")

## O que a produção disse (contagens agregadas e catálogo, 01/10)

- **71 contas, 18 linhas em `perfis_share`, 6 estantes públicas ligadas.**
  53 contas não têm linha nenhuma (28 delas com obras): a linha nasce na
  primeira vez que a pessoa liga, e não no cadastro.
- `perfis_share`: `share_id uuid not null default gen_random_uuid()`,
  `share_enabled boolean not null default false`. A RLS é "só o dono" para
  ler, criar e mudar; não há política de apagar.
- **Pastas publicadas: 3, todas "no perfil", de uma conta só. Nenhuma por
  link, nenhum evento `listou` no feed.** Há 9 pastas (duas ou mais obras
  com a mesma `serie`) em 4 contas.
- `estante_publica(share)`, que `anon` executa, devolve de toda obra não
  arquivada: nome, **link de leitura**, capítulo, status, favorita, nota,
  capa, tags, totais, pasta, data e tipo — e o nome de exibição do dono. A
  página pública da web não desenha o link de leitura, mas ele vem na
  resposta.

## O recorte

Entrou o `EstantePublicaCard` da web (Configurações → Privacidade), como a
tela **Estante pública** (`app/compartilhar.tsx`), aberta pela Conta →
"Compartilhar":

- o interruptor "Ativada/Desativada";
- o link, selecionável, e **Compartilhar**, que abre a folha do sistema pelo
  `Share` do próprio React Native — nenhuma dependência nova, nenhuma
  permissão;
- **Gerar novo link**, com confirmação em duas etapas ("Confirmar? O link
  atual para de funcionar"), oferecido também com a estante desligada —
  como a web, que aprendeu que é justamente quem está desligado que pode
  trocar o token antes de a porta abrir;
- o **aviso do link antigo** (até agosto de 2026 o token podia ser lido por
  qualquer pessoa logada), com o texto e a chave da web, uma vez por conta
  neste aparelho. Apagar a conta leva a marca junto.

Ficou de fora:

- **Publicar a pasta por link** (`PublicarPasta` da web). Ninguém usa (zero
  em produção), e na web publicar por link **anuncia no feed** (`listou`) e
  despublicar apaga o anúncio: o feed está fora (regra 8), e publicar pelo
  app sem o anúncio, ou despublicar deixando o anúncio para trás, seria
  divergir da web justo numa regra de privacidade. A opção "no meu perfil" é
  social (Passo 11).
- **Compartilhar uma obra.** Não existe página pública de uma obra. O que
  sobraria para mandar é o nome — ou o link de leitura, que o app esconde
  até dos amigos (`FORA_DA_TELA_DO_AMIGO`). Uma página de obra pede função
  nova no banco: decisão do dono.
- **Copiar para a área de transferência.** Seria o `expo-clipboard`,
  dependência nova (regra 10); a folha do sistema já tem "Copiar" nas duas
  plataformas, e o link na tela é selecionável.
- **Abrir o `?share=` dentro do app.** Link universal pede o Team ID da Apple
  e a impressão da chave Android (dono; Passo 13).

## Decisões

### O que a tela mostra é o que o servidor respondeu

Sem fila e sem otimismo, como na web. Ligar e desligar um link público é
configuração da conta, e não do aparelho: dizer "Desativada" offline, com o
link ainda abrindo no servidor, seria a pior mentira possível aqui. Toda
gravação que falha é seguida de uma **releitura** — a resposta pode ter se
perdido depois de o banco gravar —, e se nem a releitura responde, os
controles somem e a tela pede "Tentar de novo". Nenhuma frase de falha diz
"nada mudou". Ler e falhar também não vira "desativada": vira erro (o
defeito que a web corrigiu no `buscarPerfil`).

### Duas diferenças da web, as duas a favor da pessoa

- **O app manda o estado querido**, e não "o contrário do atual". A web lê o
  banco e inverte, e com isso um toque numa tela velha faz o oposto do que
  estava escrito no botão. Mandando o valor, tocar duas vezes é inofensivo.
- **O app grava só `perfis_share`.** O `salvarPerfil` da web serve para tudo
  e regrava a linha de `perfis` inteira junto; aqui não há perfil para
  regravar. Um upsert pela chave `user_id`: a linha nasce na primeira vez
  (com o token que o banco sorteia) e, dali em diante, só a coluna mandada
  muda. Desligar não troca o link — religar devolve o mesmo endereço.

### O token não chega ao log (regra 7)

O `share_id` é credencial: quem o tem abre a estante sem login (o `scrub.js`
da web o chama de "o pior item desta lista"). Três camadas:

- o erro do PostgREST sobe **sem o `details`** — numa colisão de chave única
  ele traz o valor ("Key (share_id)=(…) already exists"); só o código e a
  mensagem passam;
- o logger redige toda chave com `share` (`share_id`, `shareId`) e o valor
  de `?share=` e `?lista=` dentro de qualquer texto;
- a falha da folha do sistema não é registrada: o que ela traria é o
  conteúdo, e o conteúdo é o token.

### O que a tela diz que o link mostra

"…o seu nome e as obras que não estão arquivadas: capa, nome, status,
progresso, nota, favoritas, tags, pastas e o link de onde você lê. A
anotação privada e a resenha não vão." É o que a `estante_publica` devolve,
conferido no catálogo de produção — incluindo o link de leitura, que a
página não mostra mas a resposta traz. Dizer menos do que vai seria pior.

### O que vai na folha

O iOS tem campo próprio para o endereço (e mostra a prévia do link no topo
da folha): `{ message: "Minha estante no Estanty", url }`. O Android só leva
`message`, e o endereço vai **dentro** do texto — sem isso quem recebe ganha
a frase sem o link. Os três retornos da web viram dois: compartilhar e
cancelar não pedem aviso; só a folha que não abre fala, e ensina a copiar à
mão pelo link selecionável.

### As frases são as da web, e um teste confere

O `EstantePublicaCard.jsx` não exporta nada puro para um vetor (as frases
moram no JSX). O teste lê o arquivo da web e confere, palavra por palavra,
o aviso do link antigo, os três avisos de sucesso, o título e o texto da
folha, a chave do aviso e o formato `?share=`. Se a web mudar uma frase, o
app fica sabendo.

### Um endereço do site só

`SITE = "https://estanty.com.br"` mora em `nucleo/compartilhar.ts`, e o
link da recuperação de senha (`DESTINO_DA_RECUPERACAO`) passou a sair dele.

## Custo

Bundle **+22,6 KiB no iOS (+23.116 bytes) e +22,5 KiB no Android
(+23.040)**, só JavaScript: iOS 4.813.989 bytes, Android 6.081.254, medido
numa cópia limpa. **Folga de 74 KiB nas duas.** Nenhuma dependência nova.
O teto (ADR 0030) já não cabe um passo de tela dos últimos (22 a 57 KiB):
precisa de nova conta do dono antes do próximo.

## Mutações

Quarenta e dois mutantes no núcleo, no serviço, na folha, na ligação com o
Supabase, no logger, na faxina da conta e na tela. Na primeira rodada, 39
pegos, 2 escaparam e 1 não rodou (o prettier tinha mudado a linha):

- o aviso aceitava qualquer marca como "dispensado" (`v !== null`) — virou
  teste com a marca "0";
- a trava de "uma gravação de cada vez" não tinha teste (o interruptor já
  fica desligado, e a guarda é para quem chamar mesmo assim) — virou teste
  com a gravação presa no meio.

Na segunda rodada, os três foram pegos: **42 de 42**.

## Decisões pendentes

- **O teto de tamanho**: 74 KiB de folga não cabem o próximo passo de tela.
  Recomendo refazer a conta como no 9d (o medido agora mais uma folga que o
  dono escolher) antes do Passo 12.
- **A `estante_publica` entrega o link de leitura de cada obra** a quem tem
  o token, sem conta, e a página não o usa. O app esconde essa coluna até
  dos amigos. Tirá-la da função é SQL novo (não destrutivo) em produção:
  decisão do dono. Recomendo tirar.
- **Publicar a pasta por link ou no perfil** no app: vai com o Passo 11, ou
  antes, se o dono decidir publicar sem o anúncio no feed.
- **Uma página pública de uma obra**, se o dono quiser compartilhar obra
  por obra.

## Riscos

- **Nada disto rodou num aparelho**, e a folha do sistema só existe num.
  Quais apps de destino respeitam `title` no Android, e se algum duplica o
  link no iOS (texto + `url`), só se vê no dedo.
- O upsert precisa das políticas de criar, mudar e ler juntas. As três
  existem em produção (conferido em 01/10), mas os testes usam dublê.
- Dois aparelhos (ou a web e o app) mudando ao mesmo tempo: vale o último,
  como na web entre abas.

## Complemento: o esqueleto, o selo e a caixa do link (Fase 4, passo 3, 10/12)

- **Carregando, a tela mostra o esqueleto dela**: o cartão, uma linha de
  título e o botão, dentro da `View` com o nome "Carregando" que o teste
  espera sumir.
- **O estado vira um selo**: "ATIVADA" em verde ou "DESATIVADA" apagada,
  no `rotulo` (11), com borda fina na mesma cor (`contorno` quando
  desligada). O selo fica sobre a `surface` para o verde manter o
  contraste.
- **O link mora numa caixa fina** (borda de 1 em `contorno`, fundo
  `surface2`), como o cartão que só informa (ADR 0078), e continua
  selecionável.
- **Os avisos usam o `AvisoDoFormulario`**, dentro de uma região que
  avisa o leitor de tela; o erro ganha o papel de alerta.
- **Os botões respondem ao toque numa `View` de dentro**; o `Pressable`
  guarda o 48, a borda e o canto.

### Testes

`compartilhar-tela.test.tsx`: o esqueleto com três peças, o selo nos dois
estados, a caixa do link, o aviso como alerta e os botões com 48.
