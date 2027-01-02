import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AREAS,
  SITE_PAGES,
  areaFilter,
  cleanSitePath,
  sitePage,
  sitePageName,
} from "./site-pages.ts";

test("conta as páginas públicas do site inteiro", () => {
  for (const path of [
    "/",
    "/optione/",
    "/atendimento/cadastro?x=1",
    "/viva-rota-dos-milagres/termos#a",
  ]) {
    assert.ok(sitePage(path), path);
  }
  assert.equal(sitePage("/optione/")?.path, "/optione");
  assert.equal(sitePage("/lp/oferta-janeiro")?.area, "landing");
  assert.equal(sitePageName("/lp/oferta-janeiro"), "Landing page · oferta-janeiro");
});

test("deixa de fora login, portal do cliente, widget e testes", () => {
  for (const path of [
    "/admin",
    "/admin/visitas",
    "/amt-admin",
    "/crm/leads",
    "/atendimento",
    "/atendimento/conversas",
    "/atendimento/nova-senha",
    "/portal/abc123",
    "/widget/suporte",
    "/leitor-codigo-barras",
    "/api/public/visita",
    "/lp/",
    "/lp/a/b",
  ]) {
    assert.equal(sitePage(path), null, path);
  }
});

test("toda página tem área conhecida e caminho único", () => {
  const paths = new Set<string>();
  for (const page of SITE_PAGES) {
    assert.ok(AREAS.includes(page.area), page.path);
    assert.equal(cleanSitePath(page.path), page.path);
    assert.ok(!paths.has(page.path), page.path);
    paths.add(page.path);
  }
  assert.deepEqual(areaFilter("landing"), { paths: [], prefixes: ["/lp/"] });
  assert.ok(areaFilter("optione").paths.includes("/optione/teste-gratis"));
});
