# 0024 — Ler: a sessão de leitura como recurso do sistema

Data: 2026-10-01
Situação: aceita, com uma decisão pendente do dono (o Firebase — ver abaixo)
Contexto do passo: Passo 10 do prompt mestre

## O que existe agora

A aba Ler deixou de ser um esqueleto. Começa-se só com o cronômetro (o dono
pediu, na web: "pode ser só o timer com o tempo") ou por uma obra em
"Lendo"; dentro da sessão há o limite de leitura (15/25/45 min ou
personalizado), a pausa (5/10/15 ou personalizado), pausar e retomar a
sessão, voltar da pausa, +5 min, cancelar, encerrar com confirmação, e o
contador de capítulos da obra — o mesmo `+1` da estante, que grava a
leitura. "Nesta sessão: +N" é derivado das leituras gravadas desde o início
da sessão, e não um contador a mais.

## As decisões

**A regra é a da web, e não uma releitura dela.** As funções de tempo de
`lib/sessaoLeitura.js` e a máquina de estados que mora DENTRO do slice do
Zustand (`store/sessaoLeituraSlice.js`) foram portadas para
`nucleo/sessaoLeitura.ts`. O slice não exporta funções puras, então o
gerador (`vetores/gerar-cronometro.mjs`) **dirige o slice real** com um
relógio de mentira e grava o estado depois de cada ação: 15 roteiros,
6 linhas do tempo, 19 validações. O porte reproduz cada passo, inclusive as
sutilezas que uma releitura erraria (o fim da pausa deixa a sessão
"pausada", e não "lendo"; quando os dois terminam juntos, conta a pausa;
`+5` depois do fim recomeça um limite de 5).

**Nenhum timer em segundo plano; instantes no SQLite.** A sessão mora em
`sessao_leitura` (uma linha por conta) e é validada na volta como na web:
forma errada descarta, campo estragado descarta só o cronômetro, mais de
24 h volta perguntando, mais de 7 dias some, teto de 12 h. O tique de 1 s
existe só com a tela em foco e só redesenha. O controle
(`recursos/sessao/controle.ts`) é uma função comum, fora do hook, e o
teste prova que uma instância NOVA lendo o mesmo banco — a reabertura
depois de o app morrer — mostra o tempo certo.

Um achado ao escrever esse teste: na volta, o cronômetro que venceu com o
app morto volta "finalizado" **sem aviso na tela**, porque a validação já
reconcilia. A web faz igual. No app, quem anuncia esse fim é a notificação
do sistema, na hora certa — o teste foi ajustado para o comportamento
real, e não o contrário.

**O fim é avisado por notificação LOCAL agendada.** O plano de avisos é
uma função pura da sessão; a cada mudança, a porta cancela os dois avisos e
agenda o que o plano manda (pausar e cancelar tiram o aviso; +5 o empurra).
A permissão é pedida no **primeiro cronômetro**, e não na abertura do app.
Sem permissão o cronômetro funciona igual, e a tela diz que o fim só
aparece com o app aberto. No Android o som é do canal, então há dois
canais (com e sem som) e a preferência escolhe o canal.

**Som, vibração e tela acesa são preferências do aparelho.** Som começa
desligado, como na web. "Vibrar" e "manter a tela acesa" são novos no app;
a tela acesa só vale com a preferência ligada, a tela em foco e a sessão
lendo — pausada ou em pausa, a tela apaga como sempre.

## As dependências novas (regra 10)

| | `expo-notifications` 57.0.21 | `expo-keep-awake` 57.0.2 |
|---|---|---|
| licença | MIT | MIT |
| manutenção | Expo, a mesma linha do SDK 57 (versão de `bundledNativeModules.json`) | idem |
| tamanho em `node_modules` | 3.784 KiB, e traz `badgin` e `expo-application` | 304 KiB, sem dependências |
| permissões Android (manifesto do módulo) | `POST_NOTIFICATIONS` (pedida em tempo de execução no Android 13+) e `RECEIVE_BOOT_COMPLETED` (é ela que reagenda o aviso depois de reiniciar o aparelho) | nenhuma |
| nativo | **`com.google.firebase:firebase-messaging:25.0.1`**, mais um service de mensagens do Firebase | — |

O bundle JS cresceu 148 KiB no Android (4.020 KiB) e 140 KiB no iOS
(3.724 KiB), com a tela inteira dentro. O `npm install` também subiu
`expo-constants` de 57.0.18 para 57.0.20, dentro da faixa do SDK.

**O que não deu para medir:** o manifesto MESCLADO do APK — as permissões
que o Firebase e as dependências dele somam. Pede o SDK Android e o Maven
do Google, e `dl.google.com` é bloqueado pela política de rede deste
ambiente. A conferência é a mesma já pendente para as permissões do ADR
0020: `eas build` e `aapt dump permissions`.

## A decisão que é do dono

O Firebase Messaging entra no binário mesmo sem push remoto: o app não tem
`google-services.json`, então ele não se inicializa nem gera token. Mas
estar no binário pesa no tamanho, pode somar permissões e entra na
declaração de Data Safety. Isso é privacidade (regra 12).

**Recomendação: aceitar.** Push remoto no Android passa obrigatoriamente
pelo Firebase Cloud Messaging, então o Passo 13 o traria de qualquer jeito.
Se a decisão for não, a saída é pequena: trocar `avisosDoSistema` por
`avisosDesligados` (a porta existe para isso), remover o pacote, e o
cronômetro continua igual — só não avisa com a tela bloqueada.

## O que ficou para depois, e por quê

- **Live Activity (iOS)** e **contagem viva na notificação (Android)**:
  exigem extensão nativa e config plugin próprios, e só se julgam num
  aparelho. O prompt prevê isso: "se ficar para depois do MVP, notificação
  local agendada para o fim".
- **O critério de aceite do prompt** — "timer correto após bloquear a tela
  30 min, após kill e após reiniciar o aparelho" — está provado em teste
  para a parte que é do app (o tempo derivado e a reabertura). Que o aviso
  dispare com a tela bloqueada e volte depois de reiniciar é do sistema e
  do `expo-notifications`, e só um aparelho prova.
- O card de sessão ativa na Pilha e o botão central Ler são do Passo 8.
