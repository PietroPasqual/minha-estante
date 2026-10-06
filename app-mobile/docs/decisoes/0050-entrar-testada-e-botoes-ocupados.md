# 0050 — A tela Entrar testada: o botão sem nome e os dois toques

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho; uma das duas telas sem
teste de render que o ADR 0049 deixou

## O que havia

A tela **Entrar** (`app/entrar.tsx`, 396 linhas) tinha só conferências no
texto-fonte (`porta-de-entrada.test.ts`):

- o `guard` invertido;
- os dois links dos documentos;
- a senha que não vai ao registro.

O serviço (`recursos/auth/servico`) tem teste próprio. **A tela nunca tinha
sido desenhada num teste.**

## O que entrou

`entrar-tela.test.tsx`, com 17 casos. A tela é desenhada com o serviço de
verdade e o cliente do Auth simulado.

- **Entrar (8 casos):**
  - o e-mail sai aparado e em minúscula, e a senha como veio;
  - sem e-mail ou senha, a tela diz o que falta e não chama o servidor;
  - a recusa do servidor vira frase, e o aparelho vibra;
  - enquanto espera, o botão fica ocupado e não manda de novo;
  - dois toques antes de a tela redesenhar mandam um pedido só;
  - uma falha não prevista é dita e vai ao registro sem a senha, e a trava
    solta;
  - a senha fica escondida até a pessoa pedir;
  - o gerenciador de senhas recebe a senha atual.
- **Criar conta (3 casos):**
  - o nome, a regra da senha e a senha nova para o gerenciador;
  - a senha fraca barrada antes da rede;
  - o nome aparado, a frase do e-mail e a volta ao entrar sem a senha.
- **Recuperar a senha (2 casos):** só o e-mail, com o link para o site; e
  o e-mail que falta.
- **Trocar de modo (2 casos):** limpa o aviso de sucesso e o erro do modo
  anterior.
- **Os documentos (2 casos):** os Termos e a Política abrem as páginas
  certas; o navegador que não abre vai ao registro.

## Defeito 1: o botão ocupado ficava sem nome

Enquanto o pedido corre, o botão principal troca o texto pela roda de
carregamento. O texto era o único nome do botão. **Ocupado, ele ficava sem
nome nenhum**: o leitor de tela dizia só "botão, desativado".

O teste tropeçou nisso: não havia como achar o botão pelo nome.

**O mesmo padrão em outras três telas.** As rodas de carregamento soltas já
tinham nome (Bloqueados, Estante pública, Dados, Estatísticas, Perfil,
Privacidade, a exportação). As que ficam **dentro de um botão**:

| Botão                                    | Antes                                      |
| ---------------------------------------- | ------------------------------------------ |
| "Entrar" / "Criar conta" / "Enviar link" | sem nome enquanto ocupado                  |
| "Sair da conta" (Conta)                  | sem nome enquanto ocupado                  |
| "Apagar a minha conta" (exclusão)        | sem nome enquanto ocupado                  |
| "Buscar no catálogo" (Nova obra)         | com nome, mas sem dizer que estava ocupado |

**A correção:** o nome do botão fica fixo (`accessibilityLabel`), e o
estado passa a dizer "ocupado" (`busy`) enquanto a roda gira.

Cada um dos quatro ganhou um caso que acha o botão **pelo nome e pelo
estado ocupado**. Os três novos estão nos testes da Conta, da exclusão e
da Nova obra.

## Defeito 2: dois toques mandavam dois pedidos

A primeira rodada de mutações deixou escapar a remoção da guarda `if
(ocupado) return`. **Ela não protegia nada.** O `ocupado` que ela lê é o da
renderização em que o toque aconteceu.

- Dois toques **antes de a tela redesenhar** passam os dois pela guarda.
  Num Android fraco (regra 11), isso dura centenas de milissegundos.
- Depois de redesenhar, quem barra o toque é o `disabled` do botão, e a
  guarda não faz diferença.

**O teste provou:** dois toques no mesmo instante chamaram o login duas
vezes. Num cadastro, o segundo pedido falharia com "já cadastrado" logo
depois do sucesso.

**O mesmo padrão em cinco lugares:**

- Entrar;
- conferir a senha, na exclusão da conta;
- **apagar a conta**;
- o "Sair" da Conta, que ainda roda no fecho do alerta;
- a busca da Nova obra.

As telas mais novas (Bloqueados, Dados, Privacidade, a exportação) já
usavam uma trava por referência, desde o ADR 0041. Os cinco lugares
passaram a usar a mesma trava: ela é tomada no toque, sem esperar a tela,
e solta no `finally`.

Cada um ganhou um caso:

- dois toques antes de redesenhar fazem **um** pedido;
- onde há falha, a trava solta e dá para tentar de novo.

## Uma observação, sem mudança

**Trocar de modo com um pedido em curso:** a resposta cai no modo novo (por
exemplo, o erro do login aparece em "Criar conta"). Os links ficam ativos
durante a espera. É raro e não perde nada; fica registrado.

## Mutações

**Primeira rodada: 28 mutantes, 26 pegos.** Os dois que escaparam:

- **tirar a guarda `if (ocupado) return`** — o que revelou o defeito 2;
- **não limpar o aviso de sucesso ao trocar de modo** — faltava o caso, e
  ele entrou.

**Segunda rodada, com as travas: 35 mutantes, 35 pegos.** Eles cobriram:

- em Entrar: o nome e o estado ocupado do botão; a trava e a liberação
  dela; o erro, a vibração e o registro; o que cada sucesso diz e faz; a
  limpeza ao trocar de modo; a senha escondida; o autocompletar; os campos
  de cada modo; os links; o nome que vai no cadastro;
- nas outras quatro telas: o nome e o estado ocupado dos botões; as travas
  voltando ao estado antigo (conferir a senha, apagar, sair, buscar); a
  trava que não solta depois da falha (apagar, buscar).

**Um caso a mais:** a trava da saída que não solta depois de uma falha
escapava porque não havia teste da falha na saída. O caso entrou, e o
mutante foi pego.

**36 de 36.**

## Custo

Bundle **+511 bytes** nas duas (iOS 5.093.384, Android 6.360.239), numa
cópia limpa. **A folga caiu para 17 KiB.**

## Riscos

- **Nada disto rodou num aparelho.** Como o VoiceOver e o TalkBack leem o
  estado "ocupado" só se ouve no aparelho.
- O link da recuperação de senha leva ao site, e não de volta ao app: o
  link universal depende do Team ID da Apple e da chave do Android, que são
  do dono.

## O que fica

A **Estante** (703 linhas) é a última tela sem teste de render. O
diagnóstico já achou um candidato: quando a leitura falha, a tela diz
"Estante vazia" e "0 obras" junto com o aviso de erro.
