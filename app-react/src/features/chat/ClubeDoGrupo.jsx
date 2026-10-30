import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import * as clubeService from "../../services/clubeService";
import { progressoNoClube } from "../../lib/clube";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { estaArquivada } from "../../lib/arquivo";
import "./clube.css";

// ---------- o grupo como clube de leitura ----------
// O grupo era só uma sala de chat. Com uma obra do clube fixada, o topo
// mostra em que capítulo cada membro está nela — a barra da Trilha,
// para o grupo todo —, e a mensagem que começa com "[cap. 45]" fica
// coberta para quem ainda não chegou lá (ver Conversa.jsx).
//
// Quem fixa e troca é o dono, pela política "dono edita o grupo" que já
// existia. Os outros membros só veem.
//
// Num banco sem o supabase/grupo-clube.sql as colunas não existem: o
// grupo chega sem `obra_nome`, ninguém vê clube, e fixar avisa que não
// deu certo — o chat continua igual ao de antes.
export default function ClubeDoGrupo({ grupo, membros }) {
  const user = useStore((s) => s.user);
  const nomes = useStore((s) => s.nomes);
  const minhas = useStore((s) => s.obras);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const [porPessoa, setPorPessoa] = useState(null);
  const [escolhendo, setEscolhendo] = useState(false);

  const souDono = grupo.dono === user.id;
  const clube = grupo.obra_nome ? { nome: grupo.obra_nome, tipo: grupo.obra_tipo } : null;
  const chaveMembros = membros.join(",");

  useEffect(() => {
    if (!clube) return;
    let vivo = true;
    clubeService
      .obrasDoClube(chaveMembros.split(","), clube.tipo)
      .then((p) => vivo && setPorPessoa(p))
      .catch(() => vivo && setPorPessoa({}));
    return () => {
      vivo = false;
    };
    // `clube` é derivado de duas strings: elas são a dependência real.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupo.obra_nome, grupo.obra_tipo, chaveMembros]);

  const linhas = useMemo(
    () =>
      progressoNoClube(clube, porPessoa, membros).sort(
        (a, b) => (Number(b.obra?.chapter) || -1) - (Number(a.obra?.chapter) || -1)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grupo.obra_nome, grupo.obra_tipo, porPessoa, chaveMembros]
  );

  const fixar = async (obra) => {
    setEscolhendo(false);
    try {
      await clubeService.definirObraDoClube(grupo.id, obra);
      await carregarSocial(true);
    } catch (e) {
      mostrarToast("Não foi possível fixar a obra do clube.");
    }
  };

  // O dono escolhe entre as obras que ele mesmo está acompanhando: é a
  // obra que ele propõe ler junto, e ela já tem nome e tipo certos.
  const candidatas = useMemo(
    () =>
      minhas
        .filter((o) => !estaArquivada(o) && ["lendo", "comecar", "em_pausa"].includes(o.status))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [minhas]
  );

  if (!clube && !souDono) return null;

  if (!clube || escolhendo) {
    return (
      <div className="clube">
        {escolhendo || !clube ? (
          <label className="clube-escolher">
            <span className="clube-rotulo mono">Obra do clube</span>
            <select
              defaultValue=""
              onChange={(e) => {
                const obra = candidatas.find((o) => o.id === e.target.value);
                if (obra) fixar(obra);
              }}
              aria-label="Escolher a obra que o grupo vai ler junto"
            >
              <option value="" disabled>
                {candidatas.length
                  ? "Escolha o que o grupo vai ler junto…"
                  : "Nada em Lendo ou Fila"}
              </option>
              {candidatas.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {tipoDe(o).label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {clube && (
          <button type="button" className="con-btn" onClick={() => setEscolhendo(false)}>
            Cancelar
          </button>
        )}
      </div>
    );
  }

  const t = tipoDe({ tipo: clube.tipo });
  return (
    <div className="clube">
      <div className="clube-cabeca">
        <span className="clube-rotulo mono">Lendo junto</span>
        <strong className="clube-obra">{clube.nome}</strong>
        {souDono && (
          <span className="clube-acoes">
            <button type="button" className="con-btn" onClick={() => setEscolhendo(true)}>
              Trocar
            </button>
            <button type="button" className="con-btn" onClick={() => fixar(null)}>
              Desfixar
            </button>
          </span>
        )}
      </div>
      {porPessoa && (
        <ul className="clube-membros">
          {linhas.map(({ uid, obra }) => {
            const nome = uid === user.id ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor";
            const total = Number(obra?.last_chapter) || 0;
            const pct = obra && total ? Math.min(100, (Number(obra.chapter) / total) * 100) : 0;
            return (
              <li key={uid} className="clube-membro">
                <span className="clube-nome">{nome}</span>
                <span className="clube-barra" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <span className="clube-cap mono">
                  {obra ? `${t.unidade} ${fmtChap(obra.chapter)}` : "ainda não acompanha"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="clube-dica label-hint">
        Comece a mensagem com [{t.unidade} 45] para cobri-la para quem ainda não chegou lá.
      </p>
    </div>
  );
}
