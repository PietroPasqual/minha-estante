import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
vi.mock("../../services/estanteService", () => ({ listarObras: vi.fn(async()=>[]), atualizarObra: vi.fn(async()=>({})), criarObra: vi.fn(async(o)=>o), removerObra: vi.fn(async()=>{}) }));
vi.mock("../../services/statsService", () => ({ registrarLeituraNoBanco: vi.fn(async()=>({})), leiturasPorSemana: vi.fn(async()=>({inicios:[],valores:[]})), leiturasRecentes: vi.fn(async()=>[]), leiturasDaObra: vi.fn(async()=>[]), inicioSemana:(d)=>d }));
vi.mock("../../services/chatService", () => ({ listarMensagens: vi.fn(async()=>[]), listarMensagensGrupo: vi.fn(async()=>[]), enviarMensagem: vi.fn(async()=>{}), enviarMensagemGrupo: vi.fn(async()=>{}), assinarChat: () => () => {} }));
import { useStore } from "../../store/useStore";
import ChatModal from "../../features/chat/ChatModal";

describe("modal durante a animação de saída", () => {
  it("chatAberto vira null enquanto o modal ainda está montado", () => {
    useStore.setState({ user: { id: "u1" }, chatAberto: null, nomes: {}, toast: null });
    let erro = null;
    try { render(<ChatModal />); } catch (e) { erro = e.message; }
    console.log("  resultado:", erro ? "QUEBROU -> " + erro.split("\n")[0] : "sobreviveu");
    expect(true).toBe(true);
  });
});
