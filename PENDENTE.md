# O que está parado, e esperando o quê

Um lugar só para o que a auditoria produziu e **não** pode ser concluído
por mim: publicação de Edge Function, segredo, rotação de chave e as
decisões de produto. Cada item diz o que trava, o comando exato quando há
um, e o que acontece se ficar como está.

Atualizado em 2026-09-02.

---

## 1. Publicar a `buscar-mangadex` — trava o PR #208

```bash
npx supabase functions deploy buscar-mangadex
```

**Por que trava.** O #208 tira do app os três proxies CORS públicos
(`api.codetabs.com`, `api.allorigins.win`, `corsproxy.org`). Hoje, quando
a Edge Function não responde, a busca de mangá cai neles — ou seja, **todo
termo digitado passa por um servidor de terceiro**, e a resposta volta
para dentro do app sem procedência. Tirar os proxies é a troca deliberada:
melhor uma busca que avisa que está fora do ar do que uma que entrega o
que a pessoa digitou a quem quer que seja.

**Se ficar como está.** Os proxies continuam no caminho e o #208 fica
aberto. Nada quebra; o vazamento de termo de busca continua.

**Mergear o #208 sem isto quebra a busca de mangá para todo mundo.**

## 2. Republicar as duas outras buscas, agora com JWT

```bash
npx supabase functions deploy buscar-tmdb
npx supabase functions deploy buscar-mangaupdates
```

Elas rodam com `--no-verify-jwt` — sem token, sem limite de chamadas, sem
limite de tamanho de corpo — e devolvem o erro cru, que carrega caminho de
arquivo, variável de ambiente e URL com chave dentro. O código novo já
está no #208; falta publicar.

## 3. O aviso de capítulo novo

```bash
npx supabase secrets set CRON_SECRET=$(openssl rand -base64 32)
npx supabase functions deploy avisar-capitulos
```

Depois, reagendar o cron pelo bloco novo do `supabase/README-push.md`
(Vault + chave `anon`).

**O que isso conserta.** Hoje qualquer pessoa logada dispara a varredura
completa; ela roda por APARELHO e não por conta (quem usa celular e PC faz
o trabalho duas vezes e recebe o aviso uma só); e o `last_chapter` é
gravado **antes** de o push sair, então um envio que falhe perde o aviso
para sempre.

## 4. Girar a service-role key

Painel → Settings → API.

O agendamento atual do cron cola a service-role key **em texto puro** na
tabela `cron.job`. Ela é a chave que ignora RLS e abre o banco inteiro:
vale tratá-la como exposta. Fazer isto **depois** do item 3, senão o cron
atual para antes de haver o novo.

---

## 5. Duas decisões de produto — `supabase/EXCLUSAO-DE-CONTA.md`

O plano de excluir conta está escrito e medido, e para em duas perguntas
que não são minhas (seção 4 daquele arquivo):

1. **A capa que um amigo copiou** aponta para o arquivo de quem está
   saindo. Apagar quebra a capa na estante do amigo; manter deixa arquivo
   de uma conta que não existe mais.
2. **A denúncia feita por quem apagou a conta** — sumir com ela apaga o
   histórico de moderação; manter guarda o vínculo com alguém que pediu
   para sair.

## 6. Uma decisão de arquitetura — a Trilha

A estante inteira de cada amigo continua descendo a cada início de sessão
(`obrasDeVarios`). Não dá para carregar sob demanda porque a aba "Trilha"
mostra a contagem de obras em comum, e essa contagem só existe depois de
baixar as estantes — carregar depois faria a aba voltar a mostrar "0",
que é um defeito já corrigido antes (está escrito no `TabsSocial.jsx`).

A saída é comparar no banco, e aí a pergunta é **como casar as obras**:

- **por nome normalizado** — cobre tudo, mas replicar em SQL o
  `normalizar` do JS pode fazer o número da aba divergir da lista de
  dentro;
- **por `midia_id`** — é igualdade de verdade, sem adivinhação, mas obra
  sem vínculo com o catálogo fica de fora da Trilha.

---

## 7. Um defeito conhecido, sem correção ainda

A comparação de notas com os amigos **nunca aparece**. O `NotasCard` faz
`mediaEDesvio(obrasAmigos)`, que lê `o.rating` — e o `obrasDeVarios` não
pede a coluna `rating`. Dá `media: null`, o `contraAmigos` devolve `null`
e a linha some. Não é número errado: é uma comparação que nunca é
desenhada.

Não foi corrigido porque a correção óbvia (pedir mais uma coluna) anda na
direção contrária do item 6. Serví-la pelo `resumo_dos_amigos` resolve as
duas, e é SQL novo.
