// ============================================================
//  N pessoas abrindo o Estanty ao mesmo tempo — teste de carga (k6)
//
//  Cada pessoa virtual faz o que o app REAL faz ao logar. A lista abaixo
//  não foi deduzida do código: foi GRAVADA rodando o build do app num
//  Chromium contra um Supabase auto-hospedado (03/12/2026):
//
//    1 POST /auth/v1/token                       o login
//   16 pedidos ao /rest/v1, em três levas        estante, social, perfil…
//    1 websocket com 2 canais                    obras-<eu> e msgs-<eu>
//
//  e depois fica com o websocket aberto, mandando o batimento a cada 25 s
//  como o `supabase-js`, por PERMANENCIA segundos — é isso que ocupa vaga
//  de conexão simultânea no Realtime.
//
//  NUNCA rode contra produção. Precisa da chave service_role para criar
//  as contas de teste, e cria contas `carga-<n>@teste.local`.
//
//  Uso (ver ../README.md, seção "Teste de carga"):
//
//    k6 run -e URL=https://api.exemplo.com -e ANON_KEY=… \
//           -e SERVICE_ROLE_KEY=… -e PESSOAS=1000 abrir-o-app.js
//
//  Variáveis:
//    PESSOAS      quantas pessoas abrem o app (padrão 100)
//    ESPALHAR     em quantos segundos os logins se espalham (padrão 60;
//                 0 = todos no mesmo instante)
//    PERMANENCIA  segundos com o app aberto depois de carregar (padrão 120)
// ============================================================
import http from "k6/http";
import ws from "k6/ws";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const URL = __ENV.URL || "http://localhost:8000";
const ANON = __ENV.ANON_KEY;
const SERVICO = __ENV.SERVICE_ROLE_KEY;
const PESSOAS = Number(__ENV.PESSOAS || 100);
const ESPALHAR = Number(__ENV.ESPALHAR || 60);
const PERMANENCIA = Number(__ENV.PERMANENCIA || 120);
const SENHA = "senha-de-carga-123";

if (!ANON || !SERVICO) throw new Error("faltam ANON_KEY e SERVICE_ROLE_KEY (-e ...)");

const tempoLogin = new Trend("estanty_login_ms", true);
const tempoAbertura = new Trend("estanty_app_pronto_ms", true);
const tempoCanal = new Trend("estanty_canal_aceito_ms", true);
const loginOk = new Rate("estanty_login_ok");
const consultasOk = new Rate("estanty_consultas_ok");
const canaisOk = new Rate("estanty_canais_ok");
const canaisRecusados = new Counter("estanty_canais_recusados");

export const options = {
  setupTimeout: "30m",
  scenarios: {
    abrir: {
      executor: "per-vu-iterations",
      vus: PESSOAS,
      iterations: 1,
      maxDuration: `${ESPALHAR + PERMANENCIA + 300}s`,
    },
  },
  thresholds: {
    estanty_login_ok: ["rate>0.99"],
    estanty_consultas_ok: ["rate>0.99"],
    estanty_canais_ok: ["rate>0.99"],
    estanty_app_pronto_ms: ["p(95)<3000"],
  },
};

const email = (n) => `carga-${n}@teste.local`;

function segundaDestaSemana() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// ---------- as contas de teste ----------
// Pela API de administração, como o painel faria. Conta que já existe
// devolve 422 e segue: rodar de novo não duplica nada.
export function setup() {
  const cab = {
    headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, "Content-Type": "application/json" },
  };
  for (let inicio = 1; inicio <= PESSOAS; inicio += 50) {
    const lote = [];
    for (let n = inicio; n < Math.min(inicio + 50, PESSOAS + 1); n++) {
      lote.push([
        "POST",
        `${URL}/auth/v1/admin/users`,
        JSON.stringify({ email: email(n), password: SENHA, email_confirm: true, user_metadata: { nick: `carga${n}` } }),
        cab,
      ]);
    }
    for (const r of http.batch(lote)) {
      if (r.status !== 200 && r.status !== 201 && r.status !== 422) {
        throw new Error(`criar conta: ${r.status} ${r.body}`);
      }
    }
  }
}

export default function () {
  sleep(Math.random() * ESPALHAR);
  const n = __VU;
  const inicio = Date.now();

  // ---------- 1. o login ----------
  const r = http.post(
    `${URL}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email: email(n), password: SENHA }),
    { headers: { apikey: ANON, "Content-Type": "application/json" }, tags: { name: "login" } }
  );
  tempoLogin.add(r.timings.duration);
  const entrou = check(r, { "login 200": (x) => x.status === 200 });
  loginOk.add(entrou);
  if (!entrou) return;
  const sessao = r.json();
  const eu = sessao.user.id;
  const token = sessao.access_token;
  const cab = { headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" } };
  const get = (caminho) => ["GET", `${URL}/rest/v1/${caminho}`, null, { ...cab, tags: { name: caminho.split("?")[0] } }];
  const post = (caminho, corpo) => ["POST", `${URL}/rest/v1/${caminho}`, JSON.stringify(corpo), { ...cab, tags: { name: caminho.split("?")[0] } }];
  const confere = (respostas) => {
    for (const x of respostas) consultasOk.add(x.status >= 200 && x.status < 300);
  };

  // ---------- 2. o websocket abre junto com a primeira leva ----------
  // No navegador o websocket abre 11 ms depois das consultas; aqui ele
  // abre depois da carga (o k6/ws bloqueia), e a carga é medida antes.
  // As três levas, na ordem e no agrupamento que o navegador gravou.
  confere(
    http.batch([
      get(`obras?select=*&user_id=eq.${eu}&order=id.asc&limit=500`),
      get("amizades?select=*"),
      get(`grupo_membros?select=grupo_id&user_id=eq.${eu}`),
      get(`metas?select=alvo,semana,lidos&user_id=eq.${eu}`),
      get(`perfis_share?select=share_id,share_enabled&user_id=eq.${eu}`),
      get(`perfis?select=*&user_id=eq.${eu}`),
      get(`molduras_cedidas?select=moldura&user_id=eq.${eu}`),
      ["HEAD", `${URL}/rest/v1/depoimentos?select=id&dono_id=eq.${eu}&status=eq.pendente`, null, { ...cab, tags: { name: "depoimentos" } }],
    ])
  );
  confere(
    http.batch([
      // o `upsert` do supabase-js: o `Prefer` é o que faz o POST virar
      // insert-ou-update, e devolver a linha
      [
        "POST",
        `${URL}/rest/v1/metas?on_conflict=user_id&select=alvo,semana,lidos`,
        JSON.stringify({ user_id: eu, alvo: 10, semana: segundaDestaSemana(), lidos: 0, updated_at: new Date().toISOString() }),
        { headers: { ...cab.headers, Prefer: "resolution=merge-duplicates,return=representation" }, tags: { name: "metas-upsert" } },
      ],
      get(`colecoes?select=nome,visibilidade,share_id&user_id=eq.${eu}`),
      get("visitas?select=total"),
      get(`seguidores?select=seguido&seguidor=eq.${eu}`),
      get("bloqueios?select=bloqueado,created_at&order=created_at.desc"),
      post("rpc/nao_lidas", {}),
    ])
  );
  const seisMeses = new Date(Date.now() - 182 * 86400000).toISOString();
  confere(
    http.batch([
      post("rpc/populares_de_sempre", {}),
      get(`leituras?select=obra_id,delta,created_at&created_at=gte.${seisMeses}&order=created_at.desc`),
    ])
  );
  tempoAbertura.add(Date.now() - inicio);

  // ---------- 3. o tempo real, e ficar com o app aberto ----------
  const wsUrl = `${URL.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${ANON}&vsn=2.0.0`;
  const canais = [
    ["obras", { event: "*", schema: "public", table: "obras", filter: `user_id=eq.${eu}` }],
    ["msgs", { event: "INSERT", schema: "public", table: "mensagens", filter: `para=eq.${eu}` }],
  ];
  let aceitos = 0;
  let respondidos = 0;
  const abriuEm = Date.now();

  const res = ws.connect(wsUrl, {}, (socket) => {
    socket.on("open", () => {
      canais.forEach(([nome, filtro], i) => {
        const ref = String(i + 1);
        socket.send(
          JSON.stringify([
            ref,
            ref,
            `realtime:${nome}-${eu}`,
            "phx_join",
            {
              config: {
                broadcast: { ack: false, self: false },
                presence: { key: "", enabled: false },
                postgres_changes: [filtro],
                private: false,
              },
              access_token: token,
            },
          ])
        );
      });
      let batida = 100;
      socket.setInterval(() => socket.send(JSON.stringify([null, String(batida++), "phoenix", "heartbeat", {}])), 25000);
      socket.setTimeout(() => socket.close(), PERMANENCIA * 1000);
    });
    socket.on("message", (texto) => {
      let m;
      try {
        m = JSON.parse(texto);
      } catch (e) {
        return;
      }
      if (m[3] !== "phx_reply" || !String(m[2]).startsWith("realtime:")) return;
      respondidos++;
      if (m[4] && m[4].status === "ok") {
        aceitos++;
        tempoCanal.add(Date.now() - abriuEm);
      } else {
        canaisRecusados.add(1);
      }
    });
  });

  // Recusa por limite chega de dois jeitos: o servidor fecha o socket
  // antes de responder, ou responde `error` no join. Os dois contam.
  const ok = res && res.status === 101 && aceitos === canais.length;
  canaisOk.add(ok);
  if (!ok && respondidos < canais.length) canaisRecusados.add(canais.length - respondidos);
}
