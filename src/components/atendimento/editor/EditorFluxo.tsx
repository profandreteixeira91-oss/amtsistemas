// Editor de fluxo do AMT Assist: o editor vem do pacote @amtsistemas/atendimento (o mesmo do chatbot do Dojo);
// aqui só se ligam as funções do servidor, os avisos, o roteador, o tema e o envio de mídia.
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { EditorFluxo as EditorPacote, type AdaptadorEditor } from "@amtsistemas/atendimento/react";
import "@amtsistemas/atendimento/estilo.css";
import {
  atdPublicarFluxo,
  atdSalvarPix,
  atdSalvarRascunho,
  type FluxoEditor,
} from "@/lib/atendimento/fluxos.functions";
import { BotaoTema } from "../atd-ui";
import { useTemaAtd } from "../tema";
import { enviarMidia } from "./midia";

const ROTAS = { fluxos: "/atendimento/fluxos", horario: "/atendimento/horario" };

const LinkAssist: AdaptadorEditor["Link"] = ({ to, children, className }) => (
  <Link to={to} className={className}>
    {children}
  </Link>
);

export function EditorFluxo({ inicial }: { inicial: FluxoEditor }) {
  const salvar = useServerFn(atdSalvarRascunho);
  const publicar = useServerFn(atdPublicarFluxo);
  const salvarPix = useServerFn(atdSalvarPix);
  const { escuro } = useTemaAtd();
  const empresaId = inicial.empresaId;

  const adaptador = useMemo<AdaptadorEditor>(
    () => ({
      salvarRascunho: (d) => salvar({ data: d }),
      publicar: (d) => publicar({ data: d }),
      salvarPix: (pix) => salvarPix({ data: { pix } }),
      enviarMidia: (arquivo) => enviarMidia(empresaId, arquivo),
      avisar: { sucesso: (m) => toast.success(m), erro: (m) => toast.error(m) },
      Link: LinkAssist,
      rotas: ROTAS,
      acoesTopo: <BotaoTema className="hidden h-9 w-9 sm:inline-flex" />,
      escuro,
    }),
    [salvar, publicar, salvarPix, empresaId, escuro],
  );

  return <EditorPacote inicial={inicial} adaptador={adaptador} />;
}
