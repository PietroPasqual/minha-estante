# 0045 — A Aparência (o tema do aparelho)

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 12i do prompt mestre ("Aparência"; requisito de
separar a configuração da conta, a preferência do aparelho e o que é
público)

## O que a web faz

O painel **Aparência** das Configurações tem um botão que alterna entre
"☀️ Tema claro" e "🌙 Tema escuro".

- **Onde fica:** no aparelho (`me-theme`, no `localStorage`). A faxina da
  conta (`limparDadosDaConta`) não leva essa chave, de propósito: "as
  preferências do APARELHO … são de quem usa o aparelho, não da conta".
- **Na primeira visita:** segue o sistema (`prefers-color-scheme`). Depois
  que a pessoa troca, fica a escolha, e **não há como voltar a seguir o
  sistema**.
- **Muda na hora**, sem botão de salvar.

O mesmo painel tem ainda:

- "Mostrar anotações no card", outra preferência do aparelho;
- a vitrine do perfil (moldura, insígnias, status, "lendo agora", ordem dos
  módulos, a estante para quem visita).

## O que o app tinha

O tema seguia o sistema (`useColorScheme`), sem escolha. O `app.json` já
declarava `userInterfaceStyle: "automatic"`.

## O recorte

- Uma tela **Aparência** (`app/aparencia.tsx`), aberta pela Conta numa
  seção nova, **"Este aparelho"**, separada das seções que vão para o
  servidor.
- Ficam de fora:
  - **"Mostrar anotações no card":** o card do app **nunca** mostra a
    anotação, então não há o que ligar;
  - **a vitrine do perfil:** é configuração da conta, não do aparelho, e
    fica para o passo dela.

## Decisões

### Três escolhas, e não duas

No celular, a escolha mais comum é seguir o sistema (o modo escuro que
liga ao anoitecer), e a web não deixa voltar a ela depois de trocar.

O app oferece **do sistema**, **claro** e **escuro**, com "do sistema" como
padrão: é o que o app já fazia, então quem nunca abrir a tela não vê
diferença.

Não há vetor: a regra da web é uma linha que lê o `localStorage` e o
`matchMedia`. A do app (`src/nucleo/aparencia.ts`) é outra de propósito,
coberta por casos.

### Do aparelho, e não da conta

A chave é `aparelho:tema`, sem o id de conta nenhuma.

- **A faxina da conta não a leva**, como a da web não leva o `me-theme`. O
  teste da faxina passou a exigir isso.
- **Não sobe, não desce e não vai para a exportação.**
- **A tela diz:** "A escolha fica neste aparelho. A web e os seus outros
  aparelhos têm a escolha deles."

### O sistema acompanha o app

A escolha vai também para `Appearance.setColorScheme`:

- "claro" vira `light`;
- "escuro" vira `dark`;
- "do sistema" vira `unspecified`, que devolve a decisão ao celular.

Assim o que o sistema desenha (alertas, teclado, seletores) fica no mesmo
tema do app, sem dependência nova.

### Sem piscar na abertura

A escolha é lida **antes** de a splash sumir: o `_layout` espera as fontes
**e** a escolha. Abrir no tema do sistema e trocar um instante depois
piscaria a tela inteira para quem escolheu o contrário.

Ler nunca trava a abertura: sem o banco, vale "do sistema", e a falha vai ao
registro.

### Muda na hora; a falha de gravar é dita (regra 5)

Como na web, não há botão de salvar: tocar muda o tema. Se a gravação no
aparelho falhar, a tela diz que o tema mudou mas **não ficou guardado**, e
que ao reabrir o app volta ao anterior.

### De passagem: o nome da entrada de Dados e backup

O botão da Conta ainda dizia "Exportar a estante (backup)", mas a tela já
importa (12g) e exporta tudo (12h). Agora ele diz **"Dados e backup"**, e
a dica fala das três coisas.

## Custo

Bundle **+7,5 KiB** (iOS +7.704 bytes, Android +7.690): iOS 5.075.433,
Android 6.342.289, numa cópia limpa. **A folga é de 35 KiB nas duas.**

## Mutações

**Vinte e um mutantes, 21 pegos na primeira rodada.** Eles cobriram:

- o padrão;
- o valor guardado inválido;
- as três regras do tema efetivo;
- o "unspecified";
- a chave do aparelho e a leitura que falha;
- a ida ao sistema;
- a escolha que não muda, a gravação, o tema e as cores no provedor;
- o toque na escolha marcada, o aviso que some, o estado do rádio e o
  registro na tela;
- a espera da splash e o provedor sem gravação no `_layout`;
- a entrada na Conta.

## Riscos

- **Nada disto rodou num aparelho.** O `Appearance.setColorScheme` muda o
  tema do sistema só **para o app**. Ver o teclado e os alertas
  acompanharem é coisa de aparelho.
- **No Android**, a barra de navegação do sistema pode não seguir a
  escolha em todas as versões.

## Complemento: a miniatura de cada tema (Fase 3, passo 4, 10/12)

- **Cada opção mostra uma miniatura de 44×44 do tema**, feita só de
  `View`. Ela tem o papel do tema, a faixa vermelha de 6 no alto e dois
  mini-cartões `surface` com um filete na tinta.
  - As cores vêm de `cores.claro` e `cores.escuro`, e não do tema atual:
    a miniatura do Escuro mostra o escuro mesmo com o app no claro.
  - "Do sistema" mostra metade claro e metade escuro, com uma linha de 1
    no meio. Nas metades, o recuo é menor, para os mini-cartões não
    virarem quadradinhos parecidos com caixas de marcar.
  - A moldura é fina, em `contorno`, porque a peça só informa (ADR 0078).
    Fica fora do leitor de tela.
- **O cartão da opção muda o fundo sob o dedo.** O estado fica numa
  `View` de dentro. O `Pressable` mantém a altura de 56, a borda, o papel
  `radio` e o `checked`.

### Testes

`aparencia-tela.test.tsx`:

- Claro e Escuro com as próprias cores nos dois temas do app;
- Do sistema com as duas metades e a linha;
- a faixa vermelha de cada tema;
- a miniatura fora do leitor de tela;
- o cartão com os 56.
