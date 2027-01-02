import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOJO_AREAS,
  dojoAreaFilter,
  dojoPage,
  dojoPageName,
  dojoSourceLabel,
} from "./dojo-pages.ts";

test("dá nome às páginas do Dojo, inclusive as novas por padrão do endereço", () => {
  assert.equal(dojoPageName("/dojo"), "Página inicial");
  assert.equal(
    dojoPageName("/dojo/sistema-para-academia-de-judo"),
    "Sistema para academia de Judô",
  );
  assert.equal(
    dojoPageName("/dojo/sistema-para-academia-de-hapkido"),
    "Sistema para academia de Hapkido",
  );
  assert.equal(dojoPageName("/guias/cobrar-aluno-atrasado"), "Guia · Cobrar aluno atrasado");
  assert.equal(dojoPageName("/ferramentas/grade-de-horarios"), "Ferramenta · Grade de horários");
  assert.equal(dojoPage("/dojo/auth")?.area, "cadastro");
  assert.equal(dojoPage("/dojo/app"), null);
  assert.equal(dojoPageName("/outra"), "/outra");
});

test("cada área tem filtro e as origens ganham nome", () => {
  for (const area of DOJO_AREAS) {
    const f = dojoAreaFilter(area);
    assert.ok(f.paths.length + f.prefixes.length > 0, area);
  }
  assert.deepEqual(dojoAreaFilter("guias"), { paths: ["/guias"], prefixes: ["/guias/"] });
  assert.equal(dojoSourceLabel("direto"), "Direto");
  assert.equal(dojoSourceLabel("whatsapp"), "WhatsApp");
  assert.equal(dojoSourceLabel("b2bstack.com"), "b2bstack.com");
});
