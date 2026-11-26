# 0013 — Os limites da tela são os CHECK do banco

Data: 2026-09-12
Situação: aceita

## Contexto

Fui escrever a tela de adicionar obra e precisei saber o que o banco aceita.
`supabase/integridade.sql` e `supabase/esquema-atual.sql` respondem:

| restrição | regra |
| --- | --- |
| `obras_name_check` | 1 a 300 caracteres |
| `obras_chapter_check` | 0 a 999999 |
| `obras_rating_check` | **0 a 10** |
| `obras_tags_check` | até 30 tags, de até 60 caracteres |
| `obras_status_check` | os status — quatro até 30/09, cinco desde então (ADR 0022) |
| `obras_tipo_check` | os seis tipos |

Um valor que fere qualquer um desses volta **23514**, que a fila classifica
como permanente: a operação vai para a quarentena e não sai mais de lá. Fica
salva no aparelho, aparece na tela, e nunca sobe — sem erro visível.

E `obras_rating_check` cobrou uma dívida do passo anterior: a nota vai de
**0 a 10**, não de 0 a 5. O `components/Estrelas.jsx` da web desenha cinco
estrelas em que cada **metade** vale um ponto. O componente que escrevi no
Passo 11 gravava 0,5 a 5,0. Quem desse 4 estrelas no app veria 2 na web, e 4
na web viraria 5 cheias no app. Nada estoura — os dois lados simplesmente
mostram a nota errada da mesma linha.

## Decisão

`src/nucleo/limites.ts` guarda os números e as recusas, e
`src/testes/limites.test.ts` lê os `add constraint ... check (...)` dos
`supabase/*.sql` e exige que batam. É o ADR 0009 aplicado à segunda metade do
esquema: as colunas já vinham do SQL; agora as **faixas** também vêm.

O repositório recusa antes de enfileirar, e a recusa carrega o **campo** além
do motivo, para a tela saber onde pôr a borda vermelha. O erro fica colado no
campo, e não num alerta: um alerta some ao ser fechado e leva junto a
informação de onde está o problema.

As tags digitadas passam por `lerTags`, que apara, descarta a vazia e a
repetida. O banco aceitaria as duas, e a tela ficaria com duas etiquetas
iguais.

## Uma armadilha do parser, e como o teste a evita

O mesmo CHECK aparece com duas escritas no repositório:

    status in ('lendo', 'comecar', 'finalizado', 'em_pausa')      -- a migração
    status = ANY (ARRAY['lendo'::text, 'comecar'::text, ...])     -- o retrato

São a mesma regra escrita pelo autor e pelo Postgres. O teste lê as duas
formas em vez de escolher uma, e tem uma asserção separada de que encontrou
as sete restrições que confere — sem ela, um parser que não achasse nada
aprovaria tudo em silêncio.

## Consequências

- `NOTA_MAXIMA` do componente é conferido contra `obras_rating_check`. Trocar
  um sem o outro derruba a suíte.
- As notas que já foram gravadas pelo app entre o Passo 11 e agora estão na
  escala errada no banco: um 4 que queria dizer "4 estrelas" está gravado
  como 4, que é "2 estrelas". Nenhuma nota foi gravada em produção — o app
  ainda não rodou em aparelho nenhum —, mas se rodar antes desta correção
  chegar, é uma migração de dados, e não um conserto de código.
- ~~As restrições estão todas `not valid` no banco.~~ — **medido e errado,
  corrigido em 30/09/2026.** Eu tinha lido isso do `integridade.sql`, que as
  cria `not valid` e deixa os `validate constraint` comentados. Mas elas
  foram validadas depois: consultando `pg_constraint` no projeto
  `minhaEstante`, as sete que o app confere (`obras_name_check`,
  `obras_chapter_check`, `obras_rating_check`, `obras_tags_check`,
  `obras_status_check`, `obras_tipo_check`, `leituras_delta_check`) têm
  `convalidated = true`, e não há nenhum check `not valid` pendente no
  schema `public`.

  Isso é melhor do que eu supunha: os limites valem também para o que já
  existia, e não só para escrita nova. Nada muda no app — ele já respeitava
  os números —, mas a afirmação estava errada e ler o SQL não substitui
  consultar o catálogo.
