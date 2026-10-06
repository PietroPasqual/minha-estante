# 0044 — Exportar todos os dados (Dados e backup)

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 12h do prompt mestre ("Dados e backup": exportar
todos os dados)

## O que a web faz

O "Exportar todos os meus dados" do `BackupCard` grava um `.json` com tudo o
que existe da conta no banco (`exportarTodosOsDados`).

- **De onde sai:** um manifesto de **20 fontes** (`lib/exportacao.js`):
  perfil, link da estante, meta, obras, anotações, coleções, leituras,
  amizades e seguidores (os dois lados), mensagens (as duas pontas), grupos
  com membros e mensagens, publicações, comentários, curtidas, denúncias
  feitas, inscrições de aviso e visitas ao perfil.
- **Como lê:** `select("*")`, página a página de 500, numa ordem estável. A
  leitura só para numa página **vazia**, porque o teto do servidor pode ser
  menor que o pedido.
- **Quem decide o que sai:** a RLS, porque a consulta roda com a sessão da
  pessoa. Grupos e denúncias vão sem filtro; as outras fontes filtram pela
  pessoa.
- **O arquivo** tem `app`, `tipo: "dados-completos"`, `versao`,
  `exportado_em`, `aviso`, `completo`, `incompleto?`, `contagem`,
  `arquivos_enviados` e `dados`:
  - diz por dentro que **não é restaurável**;
  - lista em `incompleto` cada parte que o servidor recusou, com o motivo;
  - leva as referências ao que a pessoa enviou ao Storage, mas não os
    arquivos.
- **A frase do fim:** "Seus dados saíram: N registros." ou "Saíram N
  registros, mas K parte(s) faltaram".

## O que a produção disse (03/10, leitura de catálogo e contagens agregadas)

- **A RLS de cada fonte:**
  - "cada um vê as próprias": perfis, link, meta, obras, anotações,
    coleções, leituras, denúncias, inscrições e visitas;
  - "os envolvidos": amizades, seguidores e mensagens;
  - "os membros": grupos, membros e mensagens de grupo, inclusive as que
    **outras pessoas** escreveram.
- **O volume é pequeno.** O máximo por conta é 736 obras, 175 leituras, 77
  publicações e 31 mensagens. O arquivo fica em centenas de KB.
- **Quatro tabelas legíveis pela pessoa ficam fora das duas exportações:**
  `bloqueios`, `depoimentos` (os que ela escreveu e os sobre ela),
  `conversas_lidas` e `molduras_cedidas`.
- **Duas tabelas guardam dado da pessoa que nem ela consegue ler:**
  `leituras_invalidas_backup` (85 linhas, 6 contas) e
  `obras_capitulo_invalido_backup` (1 linha). Ambas têm RLS ligada e
  nenhuma política. São cópias de correções antigas.

## O recorte

- **Dados e backup** ganha a seção **Exportar todos os seus dados**, e a nota
  "Ainda pela web" sai: nada da tela é mais só da web.
- **A exclusão da conta** troca "Abrir o site para exportar" pelo mesmo
  botão. É o passo "Leve uma cópia antes", que antes dizia "O app ainda não
  exporta".

## Decisões

### O manifesto e o arquivo são os da web, por vetor

`gerar-exportacao.mjs` (o 26.º gerador) grava:

- as 20 fontes com os filtros;
- a versão;
- três montagens do arquivo (sem erro; com uma parte que não é lista; com
  uma parte que faltou);
- quatro casos das referências ao Storage;
- três nomes de arquivo, com a data em UTC.

`src/nucleo/exportacao.ts` porta tudo isso, e o teste exige o mesmo arquivo,
**na mesma ordem de campos**.

### Colunas explícitas, nunca o curinga (regra 3)

Cada fonte pede a tabela inteira **coluna por coluna**
(`colunasDaExportacao`), a partir de `COLUNAS_DO_BANCO`, que o teste do
esquema confere contra o SQL do repositório. O teste "nenhuma consulta do app
usa curinga" continua valendo.

A ordem da paginação é a da web (`ORDEM_EXPORTACAO`). O teste exige que toda
tabela sem `id` tenha a sua e que toda coluna de ordem e de filtro exista.

### Diferenças deliberadas da web

- **As chaves da inscrição de aviso do navegador não saem.** São `p256dh` e
  `auth`, material de criptografia, e não dado sobre alguém. Num arquivo que
  a pessoa manda por e-mail, elas só servem a quem não devia tê-las. Saem o
  `id`, o `endpoint` e a data. Em produção há **zero** inscrições.
- **Quando nenhuma parte veio** (sem rede, sessão vencida), não sai arquivo.
  A tela diz "Não deu para falar com o servidor. Nada foi exportado.". Na
  web sai um arquivo só de listas vazias marcadas como faltando, e a frase
  diria "0 registros".
- **O plural está certo:** "1 parte faltou", e não "parte(s)".
- **O que ainda não subiu deste aparelho** fica fora do arquivo, porque o
  arquivo é do servidor. A tela conta essas alterações antes (pendentes e
  paradas da fila) e aponta "Exportar a estante", que sai do aparelho.

### "Saíram" só com a confirmação do sistema (regra 5)

A entrega é a do 12f (`entregarArquivo`): no Android, a pasta escolhida; no
iOS, a folha do sistema. Desistir é "Nada foi salvo". Na exclusão, só uma
cópia **salva** promove o "Continuar"; a saída discreta "Já tenho a cópia"
continua lá.

### O que vai ao registro (regra 7)

Só o nome da parte que falhou e o erro do servidor. Nenhuma linha, mensagem
ou anotação. O arquivo leva mensagens e anotações em texto, e a tela avisa
antes, inclusive que as mensagens que **outras pessoas mandaram** vão junto.

### Sem dependência nova (regra 10)

Rede, entrega e seletor já estavam no app.

## Decisões do dono (registradas, não tomadas)

1. **As quatro tabelas fora das duas exportações** (`bloqueios`,
   `depoimentos`, `conversas_lidas`, `molduras_cedidas`).
   - São dado da pessoa e a RLS deixa ela ler.
   - Recomendo pôr as quatro **nas duas**, web e app, numa mudança aditiva
     em `lib/exportacao.js`; o vetor leva para o app.
   - `depoimentos` traz texto de terceiros sobre a pessoa, como as
     mensagens já trazem.
2. **As duas tabelas de backup sem política.** Nem a pessoa lê, nem a
   exportação leva, e nada diz quando somem.
   - Recomendo decidir a retenção e apagá-las, o que é SQL destrutivo e
     pede o dono (regra 4).
   - A outra saída é uma política "cada um vê as próprias" com a fonte no
     manifesto.
3. **Mensagens de grupo de outras pessoas.** O arquivo leva o chat inteiro
   dos grupos, como a web já faz e como os grandes serviços fazem. É uma
   decisão de privacidade que já estava em produção, e o app não a mudou.

## Custo

Bundle **+15,6 KiB** (iOS +15.999 bytes, Android +16.005): iOS 5.067.729,
Android 6.334.599, numa cópia limpa. **A folga é de 42 KiB nas duas.**

Rever o teto (ADR 0026) é decisão do dono, e já pesa no próximo passo com
tela nova.

## Mutações

**Trinta e seis mutantes, 36 pegos na primeira rodada.** Eles cobriram:

- o manifesto: filtro, chaves de fora, colunas, ordem de tabela sem `id`,
  ordem padrão e tamanho da página;
- o arquivo: referências ao Storage, repetidas, `completo`, `incompleto`,
  contagem de parte que não é lista, data do nome, motivos e plural;
- a leitura: parar só na página vazia, o fim da faixa pedida, o erro do
  servidor, a parte vazia, "nada veio", o filtro ausente, o fim do
  andamento, a indentação e o registro;
- o componente: as paradas da fila, as duas pontas da trava, a cópia só com
  "salvo", a frase de sem servidor, o fim do andamento, o cancelado e o
  "de N";
- a exclusão: a cópia salva promove o "Continuar";
- a tela de dados: a seção.

## Riscos

- **Nada disto rodou num aparelho.** São 40 pedidos em sequência (cada fonte
  pede até a página vazia). Numa rede ruim, isso leva tempo; o andamento
  diz qual parte está sendo reunida.
- O arquivo leva conversas em texto. Onde a pessoa o guarda, e com quem o
  divide, é escolha dela; a tela avisa.
- Uma coluna nova no banco só entra no arquivo quando entrar em
  `COLUNAS_DO_BANCO`. O teste do esquema pega a diferença contra o SQL do
  repositório, mas não contra a produção.
