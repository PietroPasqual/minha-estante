# legacy/ — o que saiu de circulação

> 🧊 **Legado — congelado.** Nenhum deploy, CI ou app lê esta pasta. O
> site no ar é o [`../app-react/`](../app-react/README.md); o app nativo,
> o [`../app-mobile/`](../app-mobile/README.md).

Nada aqui é usado pelo app que está no ar. É código congelado, guardado
para consulta: dá para abrir, ler e comparar, mas ninguém deve corrigir
bug ou adicionar coisa nova nestes arquivos.

## `app-atual/` — a primeira versão (HTML + CSS + JS puro)

Foi o Minha Estante em produção até a migração para React terminar.
Três arquivos, sem build: `index.html`, `style.css` e `app.js`.

Ficou aqui porque é a referência de origem do projeto — quando surgir
"como isso funcionava antes?", a resposta está neste código. O histórico
do git veio junto: `git log --follow legacy/app-atual/app.js` mostra
tudo desde o começo.

**O que está no ar hoje é o `app-react/`.** Veja o README da raiz.

### Se um dia precisar rodar isto

Abra o `index.html` no navegador, ou sirva a pasta:

```bash
cd legacy/app-atual && python3 -m http.server 8000
```

O topo do `app.js` tem `SUPABASE_URL` e `SUPABASE_ANON_KEY` **em branco**
(`COLE_AQUI_…`) — sem eles a página para na tela de configuração. Cole a
"Project URL" e a chave anon/public de um projeto Supabase **de teste**,
e não faça commit do arquivo preenchido.

Até 26/11/2026 as duas linhas apontavam para o projeto de produção, e
este código escrevia nele. A chave anon/publishable é pública por
desenho (vai em todo bundle do site e quem protege o dado é a RLS), mas
um código congelado não tinha por que carregar o endereço de produção.
O histórico do git ainda guarda os valores antigos.

### Se um dia quiser apagar de vez

O histórico do git guarda tudo; `git rm -r legacy/app-atual` não perde
nada que não possa ser recuperado por `git log`.
