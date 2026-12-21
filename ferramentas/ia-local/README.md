# IA local da prospecção

Escreve no PC do dono as mensagens personalizadas da Prospecção do Control Center (`/admin/prospeccao`), sem API paga.
A nuvem (Edge Function `prospeccao`) continua buscando, enfileirando e enviando 24 h; o PC só escreve. Com o PC
desligado, o envio segue com as mensagens já prontas (a reserva da rodada automática guarda alguns dias).

## Instalação (feita em 21/12/2026)

- `H:/ia/llama/`: llama.cpp para Windows, só processador (`llama-bNNNNN-bin-win-cpu-x64.zip` das releases do
  ggml-org/llama.cpp). O pacote escolhe sozinho a versão do processador (`ggml-cpu-ivybridge.dll` no i5-3330).
- `H:/ia/modelos/Qwen3-4B-Instruct-2507-Q4_K_M.gguf` (unsloth/Qwen3-4B-Instruct-2507-GGUF, cerca de 2,5 GB). Outro
  modelo: ponha o `.gguf` em `H:/ia/modelos` e defina `AMT_IA_MODELO` com o nome do arquivo.
- Python: o do AMT Social (`H:/Projetos/amt-social/.venv/Scripts/python.exe`), que já tem o `keyring`.

## Segredo

O mesmo valor fica em dois lugares, nunca em arquivo:

1. no Supabase do AMT Sistemas: `npx supabase secrets set PROSPECCAO_IA_SECRET=... --project-ref yqxmxevphdumyuwlvppg`;
2. no Gerenciador de Credenciais do Windows: `python ia_local.py --guardar-segredo` (pede o valor sem mostrar).

## Rodar

- Uma rodada: `python ia_local.py` (sem empresa pendente, termina sem abrir a IA).
- Medir a velocidade sem falar com a nuvem: `python ia_local.py --teste prompt.json` (`{system, user}`).
- Registro: `H:/ia/ia_local.log` (empresa, tempo e resultado; nunca o segredo). Saída do llama.cpp: `H:/ia/server.log`.

## Agendador do Windows

A cada 15 minutos, com `pythonw.exe` (sem janela). O llama.cpp abre em prioridade baixa, só em 127.0.0.1, e fecha no
fim da rodada (no máximo 25 minutos por vez):

```
schtasks /create /tn "AMT IA local (prospeccao)" /sc minute /mo 15 /f ^
  /tr "\"H:\Projetos\amt-social\.venv\Scripts\pythonw.exe\" \"H:\Projetos\amtsistemas\ferramentas\ia-local\ia_local.py\""
```

Remover: `schtasks /delete /tn "AMT IA local (prospeccao)" /f`.

## Regras

- O prompt e a leitura da resposta ficam só na nuvem (`buildPrompt` e `parseResult` em
  `supabase/functions/prospeccao/ia.ts`): este programa não muda texto nenhum.
- Só dados públicos da empresa chegam ao PC (nome, segmento, cidade e os fatos verificados).
- Quem escolhe entre a IA local e a OpenAI é `prospeccao_config.ia_motor` (Configurações › Rodada automática).
- A nuvem confere cada resposta (`checkLocalMessages`). Na 2ª recusa na mesma empresa, a mensagem sai do texto pronto
  do segmento (`mensagensProntas`: nome, cidade e oferta do ramo), para a fila não travar.
