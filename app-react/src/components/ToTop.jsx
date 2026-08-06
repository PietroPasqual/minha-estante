import { useEffect, useState } from "react";

// ---------- Voltar ao topo ----------
export default function ToTop() {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const aoRolar = () => setVisivel(window.scrollY > 600);
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  if (!visivel) return null;
  return (
    <button
      className="to-top"
      onClick={() => {
        try {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (e) {
          window.scrollTo(0, 0);
        }
      }}
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
    >
      ▲
    </button>
  );
}
