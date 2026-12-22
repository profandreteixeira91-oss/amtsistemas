"""IA local da prospecção (decisão do dono em 21/12/2026): escreve no PC do dono as mensagens personalizadas das
empresas da Prospecção do Control Center, sem pagar API.

Como funciona (uma rodada, chamada pelo Agendador de Tarefas do Windows a cada 15 minutos):
1. pergunta à Edge Function `prospeccao` (ação "ia_pendentes", segredo PROSPECCAO_IA_SECRET) se há empresa nova sem
   mensagem. Sem nada, termina sem abrir a IA;
2. abre o llama.cpp (H:/ia/llama/llama-server.exe, só em 127.0.0.1, prioridade baixa para não travar o PC) com o
   modelo de H:/ia/modelos;
3. para cada empresa, manda o prompt que veio da nuvem (o mesmo da OpenAI, `buildPrompt` em
   supabase/functions/prospeccao/ia.ts) e devolve o texto por "ia_salvar"; quem lê e valida o JSON é a nuvem;
4. continua enquanto houver empresa e tempo (TEMPO_MAX_MIN) e fecha o llama.cpp.

O que entra no PC: só dados públicos da empresa (nome, segmento, cidade e os fatos verificados). O segredo fica só no
Gerenciador de Credenciais do Windows (serviço "amt-ia-local"), nunca em arquivo ou log.

Uso (com o Python do AMT Social, que tem o keyring):
    python ia_local.py                    uma rodada
    python ia_local.py --guardar-segredo  guarda o segredo (pede sem mostrar na tela)
    python ia_local.py --teste prompt.json escreve uma mensagem de exemplo sem falar com a nuvem (mede a velocidade)
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

PASTA = Path(os.environ.get("AMT_IA_PASTA", "H:/ia"))
SERVIDOR = PASTA / "llama" / "llama-server.exe"
MODELO = PASTA / "modelos" / os.environ.get("AMT_IA_MODELO", "Qwen3-4B-Instruct-2507-Q4_K_M.gguf")
LOG = PASTA / "ia_local.log"
TRAVA = PASTA / "ia_local.lock"
PORTA = 8089
FUNCAO = "https://yqxmxevphdumyuwlvppg.supabase.co/functions/v1/prospeccao"
KEYRING_SERVICO, KEYRING_CHAVE = "amt-ia-local", "prospeccao_secret"
TEMPO_MAX_MIN = 25          # uma rodada não passa disso (a próxima continua)
MAX_TOKENS = 1600           # análise + e-mail + WhatsApp + 2 follow-ups
CONTEXTO = 6144
ABRIR_MAX_S = 600           # tempo máximo para o llama.cpp carregar o modelo

# Windows: prioridade baixa (Idle) e sem janela de console.
IDLE = getattr(subprocess, "IDLE_PRIORITY_CLASS", 0)
SEM_JANELA = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def log(texto: str) -> None:
    linha = f"{datetime.now():%Y-%m-%d %H:%M:%S} {texto}"
    print(linha, flush=True)
    try:
        with LOG.open("a", encoding="utf-8") as f:
            f.write(linha + "\n")
    except OSError:
        pass


def falhar(texto: str) -> None:
    """Erro que encerra a rodada: vai para o log (o pythonw do Agendador não tem console)."""
    log(f"ERRO: {texto}")
    sys.exit(texto)


def segredo() -> str:
    import keyring

    valor = keyring.get_password(KEYRING_SERVICO, KEYRING_CHAVE)
    if not valor:
        falhar("Falta o segredo: rode  python ia_local.py --guardar-segredo")
    return valor


def nuvem(corpo: dict, chave: str) -> dict:
    req = urllib.request.Request(
        FUNCAO, data=json.dumps(corpo).encode("utf-8"), method="POST",
        headers={"content-type": "application/json", "x-ia-local-secret": chave},
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        corpo_erro = e.read().decode("utf-8", "replace")[:300]
        raise RuntimeError(f"nuvem respondeu HTTP {e.code}: {corpo_erro}") from None


def local(caminho: str, corpo: dict | None = None, timeout: float = 5) -> dict:
    url = f"http://127.0.0.1:{PORTA}{caminho}"
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else None
    req = urllib.request.Request(url, data=dados, headers={"content-type": "application/json"}, method="POST" if dados else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def abrir_ia() -> subprocess.Popen:
    if not SERVIDOR.exists() or not MODELO.exists():
        sys.exit(f"IA não instalada: falta {SERVIDOR if not SERVIDOR.exists() else MODELO}")
    saida = (PASTA / "server.log").open("w", encoding="utf-8")
    proc = subprocess.Popen(
        [str(SERVIDOR), "-m", str(MODELO), "--host", "127.0.0.1", "--port", str(PORTA), "-c", str(CONTEXTO),
         "-t", str(max(1, (os.cpu_count() or 4))), "--no-webui"],
        stdout=saida, stderr=subprocess.STDOUT, creationflags=IDLE | SEM_JANELA,
    )
    inicio = time.time()
    # Do disco (HD) e com o PC ocupado, carregar o modelo passou de 3 min (21/12/2026): espera até ABRIR_MAX_S.
    while time.time() - inicio < ABRIR_MAX_S:
        if proc.poll() is not None:
            falhar(f"O llama.cpp fechou ao abrir (veja {PASTA / 'server.log'})")
        try:
            if local("/health").get("status") == "ok":
                log(f"IA aberta em {time.time() - inicio:.0f} s")
                return proc
        except (urllib.error.URLError, ConnectionError, TimeoutError, json.JSONDecodeError):
            pass
        time.sleep(2)
    proc.kill()
    falhar(f"O llama.cpp não abriu em {ABRIR_MAX_S // 60} minutos")


def escrever(system: str, user: str) -> tuple[str, float, int]:
    inicio = time.time()
    r = local("/v1/chat/completions", {
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "temperature": 0.6, "top_p": 0.9, "max_tokens": MAX_TOKENS,
        "response_format": {"type": "json_object"},
        "cache_prompt": True,  # o prompt do sistema é o mesmo: o llama.cpp reaproveita entre empresas
    }, timeout=TEMPO_MAX_MIN * 60)
    texto = r["choices"][0]["message"]["content"]
    return texto, time.time() - inicio, int(r.get("usage", {}).get("completion_tokens", 0))


def travar() -> bool:
    """Uma rodada por vez (o Agendador pode chamar de novo enquanto a anterior escreve)."""
    if TRAVA.exists() and time.time() - TRAVA.stat().st_mtime < (TEMPO_MAX_MIN + 10) * 60:
        return False
    TRAVA.write_text(str(os.getpid()), encoding="utf-8")
    return True


def rodada() -> None:
    if not travar():
        log("outra rodada ainda está escrevendo")
        return
    proc = None
    try:
        chave = segredo()
        inicio = time.time()
        feitas = 0
        while time.time() - inicio < TEMPO_MAX_MIN * 60:
            pedido = nuvem({"action": "ia_pendentes", "limite": 1}, chave)
            empresas = pedido.get("empresas") or []
            if not empresas:
                if pedido.get("motivo"):
                    log(pedido["motivo"])
                break
            if proc is None:
                proc = abrir_ia()
            e = empresas[0]
            try:
                texto, segundos, tokens = escrever(e["system"], e["user"])
                r = nuvem({"action": "ia_salvar", "id": e["id"], "texto": texto, "modelo": MODELO.stem}, chave)
                feitas += 1
                log(f"{e['nome']}: {tokens} palavras-token em {segundos:.0f} s -> "
                    + ("ok" + (f", {r.get('na_fila')} na fila" if r.get("na_fila") else "") if r.get("ok") else f"recusada: {r.get('erro')}"))
            except Exception as err:  # noqa: BLE001 — devolve o erro para a nuvem contar a tentativa
                log(f"{e['nome']}: erro {err}")
                nuvem({"action": "ia_salvar", "id": e["id"], "erro": str(err)[:250]}, chave)
        if feitas:
            log(f"rodada: {feitas} empresa(s) em {(time.time() - inicio) / 60:.1f} min")
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=20)
            except subprocess.TimeoutExpired:
                proc.kill()
        TRAVA.unlink(missing_ok=True)


def teste(arquivo: str) -> None:
    """Mede a velocidade com um prompt salvo ({system, user}), sem falar com a nuvem."""
    p = json.loads(Path(arquivo).read_text(encoding="utf-8"))
    proc = abrir_ia()
    try:
        for i in range(2):  # a 2ª mostra o ganho do prompt do sistema guardado
            texto, segundos, tokens = escrever(p["system"], p["user"])
            log(f"teste {i + 1}: {tokens} tokens em {segundos:.0f} s ({tokens / max(segundos, 1):.1f}/s)")
        saida = Path(arquivo).with_suffix(".resposta.json")
        saida.write_text(texto, encoding="utf-8")
        log(f"resposta em {saida}")
    finally:
        proc.terminate()


def guardar_segredo() -> None:
    import keyring

    valor = getpass.getpass("Segredo PROSPECCAO_IA_SECRET (não aparece na tela): ").strip()
    if len(valor) < 32:
        sys.exit("Segredo curto demais.")
    keyring.set_password(KEYRING_SERVICO, KEYRING_CHAVE, valor)
    print("Segredo guardado no Gerenciador de Credenciais.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--guardar-segredo", action="store_true")
    ap.add_argument("--teste", metavar="PROMPT_JSON")
    a = ap.parse_args()
    if a.guardar_segredo:
        guardar_segredo()
    elif a.teste:
        teste(a.teste)
    else:
        try:
            rodada()
        except SystemExit:
            raise
        except Exception as err:  # noqa: BLE001 — sem console no Agendador: registra antes de sair
            log(f"ERRO inesperado: {err!r}")
            raise
