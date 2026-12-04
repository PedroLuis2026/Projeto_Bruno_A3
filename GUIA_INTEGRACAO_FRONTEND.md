# Guia de Integração Front-end ↔ Back-end — Prontuário Digital

Este documento orienta o responsável pelo **front-end** em todas as alterações necessárias nos arquivos `.html` e no `script.js` para integrar o site à API Flask já implementada, garantindo **sincronia total de rotas/payloads** e **conformidade com a LGPD (Lei nº 13.709/2018)**.

---

## 1. Configuração Base e Regras Gerais

- **URL base em desenvolvimento local:** `http://127.0.0.1:5000`
- **CORS:** já configurado no back-end expondo os headers `Content-Disposition`, `X-Document-SHA256` e `X-Saved-Document-Id`.
- **Formato padrão de erro HTTP:**
  ```json
  {
    "code": 400,
    "name": "Bad Request",
    "description": "Mensagem detalhada do erro"
  }
  ```
  > Erros do Flask-JWT-Extended (ex.: token expirado `401`) retornam `{ "msg": "..." }`. Trate `err.description || err.msg`.
- **Autenticação:** enviar o header abaixo em todas as rotas protegidas:
  ```http
  Authorization: Bearer <access_token>
  ```
- **Perfis (roles) do sistema:** `"usuario"` (Paciente), `"medico"`, `"farmacia"` e `"rh"`.

---

## 2. Regras Obrigatórias da LGPD no Front-end

1. **NUNCA salvar dados clínicos no `localStorage`:** remover o uso de `localStorage` para prontuário, CNS, diagnósticos, alergias, receitas, exames e documentos. No navegador, manter apenas tema visual (`temaProntuario`) e, durante a sessão, os tokens em `sessionStorage` (ou memória) — limpando tudo no logout (`POST /auth/logout`).
2. **Remover dados chumbados no HTML:** apagar nome, e-mail, CNS e CID fixos em `prontuario.html` e `documentos.html`; preencher tudo dinamicamente pela API.
3. **Tela inicial (`dashboard.html`) sem dados clínicos sensíveis:** exibir apenas o retorno resumido de `GET /users/dashboard` (contadores, status da conta/farmácia e profissionais autorizados).
4. **Não enviar eventos de auditoria pelo front-end:** remover chamadas como `POST /api/seguranca/auditoria`. Toda auditoria é gerada exclusivamente pelo back-end para evitar falsificação de logs.
5. **Laudo Oficial INSS removido:** excluir o botão e o painel de "Laudo Oficial INSS" de `documentos.html`. O back-end rejeita `laudo_inss` com `400 Bad Request`.
6. **Consentimento antes do acesso médico/farmácia:** se `GET /medicos/pacientes` retornar lista vazia ou qualquer rota clínica retornar `403`, exibir mensagem clara informando que o paciente precisa conceder autorização em **Meu Prontuário**.

---

## 3. Bugs e Pendências no Front-end Atual (Checklist por Arquivo)

| Arquivo | O que precisa ser corrigido / implementado |
| :--- | :--- |
| **`script.js`** | • Remover a **duplicação** de `obterBancoLocal()` e `salvarBancoLocal()` (linhas 194–211 têm variáveis inexistentes `dadosIniciais` e `localbStorage`).<br>• Substituir `chamarRotaAPI()` (mock) por um cliente `fetch()` real com refresh automático em `401` (ver Seção 5).<br>• Implementar `solicitarCodigoRecuperacao(event)` e `redefinirSenha(event)` (hoje ausentes).<br>• Atualizar `solicitarImpressao(entidade, entidadeId)` para baixar o PDF real via `POST /impressao/gerar` (`response.blob()`). |
| **`index.html`** | • Enviar `password` (texto puro via HTTPS, **nunca** `senha_hash`) + `manter_conectado` em `POST /auth/login`.<br>• Redirecionar pelo campo `data.user.type`: `"usuario"` → `dashboard.html`, `"medico"` → `medico.html`, `"farmacia"` → `farmacia.html`, `"rh"` → `rh.html` (parar de checar substring no e-mail). |
| **`recuperar-senha.html`** | • Passo 1: chamar `POST /auth/recover` e guardar `verification_token` **em variável de memória JS**.<br>• Passo 2: enviar `email`, `codigo`, `verification_token` e `new_password` em `PATCH /auth/update_password`. |
| **`cadastro.html`** | • Substituir o toggle binário (`is_medico`) por seleção de perfil (`complement`): **`usuario`**, **`medico`**, **`farmacia`** (e opcionalmente **`rh`**).<br>• Quando **`farmacia`**, exibir campos: `crf`, `uf_crf`, `cnpj` (opcional, 14 dígitos) e `nome_estabelecimento`.<br>• Enviar `name` (não `nome`), `email`, `password`, `complement`, `aceite_termos: true` e `dados_medico` / `dados_farmacia` para `POST /auth/register`. |
| **`dashboard.html`** | • Consumir `GET /users/dashboard` para preencher os cards e o banner de consentimento.<br>• Adicionar botão "Sair da conta" chamando `POST /auth/logout` com o `refresh_token`. |
| **`prontuario.html`** | • Consumir `GET /users/ficha` para preencher CNS, tipo sanguíneo, diagnósticos (CID-10) e alergias.<br>• Adicionar botão **"Baixar Prontuário (PDF)"** chamando `GET /impressao/prontuario`.<br>• Na aba de autorizações, usar `GET /users/profissionais` para localizar médico (CRM+UF) ou farmácia (CRF+UF), escolher `escopo` (farmácia somente `"receitas"`) e chamar `POST /users/autorizacoes` / `DELETE /users/autorizacoes/<id>`.<br>• Opcional recomendado (LGPD Art. 18): exibir seção "Quem acessou meus dados" usando `GET /users/historico`. |
| **`medicamentos.html`** | • Consumir `GET /receitas` (retorna cada receita com `medico_prescritor`, `data_validade`, `status` e `receita_itens[]` com `status_farmacia`).<br>• Botão "Imprimir Receita" → `GET /impressao/receita/<receita_id>` ou `POST /impressao/gerar`. |
| **`exames.html`** | • Corrigir mismatch entre HTML (`exaTitulo`, `exaData`, `exaArquivo`) e `script.js` (que procurava `exaMotor`).<br>• Enviar `FormData` (`titulo`, `data_realizacao`, `file`) para `POST /documentos/exames` e listar com `GET /documentos/exames`.<br>• Acionar OCR em `POST /documentos/<doc_id>/ocr`, ver texto em `GET /documentos/<doc_id>/ocr` e imprimir PDF em `GET /impressao/exame/<exame_id>`. |
| **`documentos.html`** | • **Remover** o botão e o card `#painelLaudoINSS` (requisito descontinuado).<br>• Corrigir IDs do formulário e incluir `<input type="file" accept=".pdf,.png,.jpg,.jpeg" required>` enviando `FormData` (`file`, `tipo_documento`, `data_emissao`, `diagnostico_id` opcional) para `POST /documentos/upload`.<br>• Listar com `GET /documentos` e baixar arquivo original com `GET /documentos/<doc_id>/download`. |
| **`medico.html`** | • Busca de paciente: `GET /medicos/pacientes?email=...` (ou `?cns=...`).<br>• **Nova seção obrigatória:** edição da Ficha Médica (`PUT /medicos/pacientes/<id>/ficha`), Diagnósticos (`POST/PATCH /medicos/pacientes/<id>/diagnosticos`) e Alergias (`POST/PATCH /medicos/pacientes/<id>/alergias`) + botão de imprimir prontuário (`GET /impressao/prontuario/<paciente_id>`).<br>• Prescrição: `POST /receitas` (já enviando `paciente_id`, `validade_dias` e array `itens[]`) e `POST /receitas/<id>/itens`.<br>• Alteração de status na farmácia: `PATCH /receitas/itens/<item_id>/status-farmacia`. |
| **`farmacia.html`** *(Criar)* | • Nova página dedicada ao perfil **`farmacia`** (acesso exclusivo a receitas autorizadas, zero acesso a prontuário/exames):<br>  1. Listar/buscar receitas autorizadas (`GET /receitas` / `?email=...`).<br>  2. Atualizar status do item (`PATCH /receitas/itens/<item_id>/status-farmacia`).<br>  3. Imprimir receita (`GET /impressao/receita/<receita_id>`).<br>  4. Gerenciar catálogo (`GET/POST /receitas/medicamentos`). |
| **`rh.html`** | • Listar contas com `GET /rh/contas` e permitir ativar/desativar com `PATCH /rh/contas/<tipo>/<id>/status`.<br>• Listar auditoria com `GET /rh/auditoria` (apenas eventos `administrativo` e `seguranca`).<br>• Botão "Imprimir Histórico" → `GET /impressao/auditoria-rh` (ou `POST /impressao/gerar` com `relatorio_auditoria_rh`). |
| **`suporte.html`** | • **Corrigir arquivo:** hoje está com o HTML duplicado de `recuperar-senha.html`. Recriar com o formulário de chamados (`email_contato`, `categoria`, `assunto`, `mensagem`) conectado a `POST/GET /suporte/chamados` (e `PATCH /suporte/chamados/<id>` no painel do RH). |
| **`termos.html` e `ajuda.html`** *(Criar)* | • Páginas referenciadas nos links dos menus laterais e no checkbox de `cadastro.html`. Ao aceitar termos logado, chamar `POST /auth/aceite_termos`. |

---

## 4. Contrato Completo da API (Sincronia de Endpoints e Payloads)

### 4.1 Autenticação (`/auth`)

| Método | Rota | Perfis | Payload de Entrada (JSON) | Resposta Esperada |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Público | `{ "email": "a@b.com", "password": "...", "manter_conectado": false }` *(aceita `"senha"`)* | `200`: `{ "access_token", "refresh_token", "user": { "id", "name", "email": {"id","email_name"}, "status", "type", ... } }` |
| `GET` | `/auth/me` | Todos logados | — | `200`: `{ "user": {...} }` |
| `POST` | `/auth/refresh` | Refresh token | Header `Authorization: Bearer <refresh_token>` | `200`: `{ "access_token": "..." }` |
| `POST` | `/auth/logout` | Refresh token | Header `Authorization: Bearer <refresh_token>` | `200`: `{ "message": "..." }` |
| `POST` | `/auth/register` | `rh` | Ver exemplos abaixo | `201`: `{ "message", "id", "type" }` |
| `POST` | `/auth/recover` | Público | `{ "email": "a@b.com" }` | `200`: `{ "message", "verification_token" }` |
| `PATCH` | `/auth/update_password` | Público | `{ "email", "codigo": "123456", "verification_token", "new_password" }` | `200`: `{ "message": "..." }` |
| `POST` | `/auth/aceite_termos` | Todos logados | `{ "tipo_termo": "termos_uso" \| "politica_privacidade", "versao_termo": "1.0" }` | `201`: `{ "message", "id", "tipo_termo", "versao_termo" }` |

**Exemplos de payload para `POST /auth/register` (RH):**
```json
// Paciente ("usuario")
{
  "complement": "usuario",
  "name": "Maria Conceição Silva",
  "email": "paciente@exemplo.com",
  "password": "SenhaForte123",
  "aceite_termos": true,
  "versao_termo": "1.0"
}

// Médico ("medico")
{
  "complement": "medico",
  "name": "Dr Roberto Mendes",
  "email": "medico@exemplo.com",
  "password": "SenhaForte123",
  "dados_medico": {
    "crm": "123456",
    "uf_crm": "PE",
    "especialidade": "Clínica Geral"
  }
}

// Farmácia ("farmacia")
{
  "complement": "farmacia",
  "name": "Ana Paula Farmacêutica",
  "email": "farmacia@exemplo.com",
  "password": "SenhaForte123",
  "dados_farmacia": {
    "crf": "54321",
    "uf_crf": "PE",
    "cnpj": "12345678000199",
    "nome_estabelecimento": "Farmácia Central"
  }
}
```
> **Validações obrigatórias:** `name` mínimo 6 letras (sem números/símbolos); `password` mínimo 8 caracteres com 1 maiúscula, 1 minúscula e 1 número; `crm`/`crf` 4–10 dígitos; `uf_crm`/`uf_crf` 2 letras; `cnpj` opcional (14 dígitos).

---

### 4.2 Área do Paciente (`/users`) — Perfil: `usuario`

| Método | Rota | Query / Payload | Resposta Esperada |
| :--- | :--- | :--- | :--- |
| `GET` | `/users/dashboard` | — | `200`: `{ "conta", "resumo": { "status_farmacia_atual", "receitas_ativas", "itens_prescritos", "exames_registrados", "processamentos_ocr", "documentos_arquivados", "autorizacoes_ativas_total" }, "autorizacoes_ativas": [...] }` |
| `GET` | `/users/ficha` | — | `200`: `{ "paciente", "ficha_medica": {...} \| null, "diagnosticos": [...], "alergias": [...] }` |
| `GET` | `/users/profissionais` | `?tipo=medico\|farmacia&registro=...&uf=...&q=...` | `200`: `{ "profissionais": [{ "id", "tipo", "name", "registro", ... }] }` |
| `GET` | `/users/autorizacoes` | `?status=ativa\|revogada\|expirada` | `200`: `{ "autorizacoes": [...] }` |
| `POST` | `/users/autorizacoes` | Médico: `{ "medico_id": 2, "escopo": "completo", "expira_em": "2026-12-31T23:59:59Z" }` *(ou `"crm"+"uf_crm"`)*<br>Farmácia: `{ "farmacia_id": 1, "escopo": "receitas" }` *(ou `"crf"+"uf_crf"`)* | `201`: `{ "message", "autorizacao": {...} }` |
| `DELETE` | `/users/autorizacoes/<id>` | — | `200`: `{ "message", "autorizacao": { ..., "status": "revogada" } }` |
| `GET` | `/users/historico` | `?limit=50&offset=0` | `200`: `{ "historico": [...], "limit", "offset" }` |

> **Escopos válidos para médico:** `"prontuario"`, `"receitas"`, `"exames"`, `"documentos"`, `"completo"`.
> **Escopo válido para farmácia:** apenas `"receitas"`.

---

### 4.3 Área do Médico (`/medicos`) — Perfil: `medico`

> Todas as rotas de paciente exigem autorização LGPD ativa (`escopo` `"prontuario"` ou `"completo"`). Sem autorização, o back-end retorna `403`.

| Método | Rota | Payload / Query | Resposta Esperada |
| :--- | :--- | :--- | :--- |
| `GET` | `/medicos/pacientes` | `?email=...` ou `?cns=...` | `200`: `{ "pacientes": [{ "id", "name", "email", "status", "escopos_autorizados" }] }` |
| `GET` | `/medicos/pacientes/<paciente_id>/ficha` | — | `200`: `{ "paciente", "ficha_medica", "diagnosticos", "alergias" }` |
| `PUT` | `/medicos/pacientes/<paciente_id>/ficha` | `{ "cns": "700102938475681", "tipo_sanguineo": "O+" }` *(CNS: 15 dígitos)* | `201`/`200`: `{ "message", "ficha_medica" }` |
| `POST` | `/medicos/pacientes/<paciente_id>/diagnosticos` | `{ "cid_codigo": "E11", "descricao": "Diabetes mellitus tipo 2", "observacoes": "..." }` | `201`: `{ "message", "diagnostico" }` |
| `PATCH` | `/medicos/pacientes/<paciente_id>/diagnosticos/<id>` | `{ "cid_codigo", "descricao", "observacoes", "ativo": true \| false }` | `200`: `{ "message", "diagnostico" }` |
| `POST` | `/medicos/pacientes/<paciente_id>/alergias` | `{ "substancia": "Dipirona", "gravidade": "leve"\|"moderada"\|"grave", "observacoes": "..." }` | `201`: `{ "message", "alergia" }` |
| `PATCH` | `/medicos/pacientes/<paciente_id>/alergias/<id>` | `{ "substancia", "gravidade", "observacoes", "ativa": true \| false }` | `200`: `{ "message", "alergia" }` |

---

### 4.4 Receitas, Medicamentos e Farmácia (`/receitas`)

| Método | Rota | Perfis | Payload / Query | Resposta Esperada |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/receitas/medicamentos` | `usuario`, `medico`, `farmacia` | `?q=...` | `200`: `{ "medicamentos": [...] }` |
| `POST` | `/receitas/medicamentos` | `medico`, `farmacia` | `{ "name", "concentracao", "forma_farmaceutica" }` | `201`: `{ "message", "medicamento" }` |
| `POST` | `/receitas` | `medico` | `{ "paciente_id": 1, "validade_dias": 15, "itens": [{ "descricao_original", "dosagem", "via_administracao", "frequencia", "duracao", "quantidade", "orientacoes", "medicamento_id": null }] }` | `201`: `{ "message", "receita": { ..., "medico_prescritor", "receita_itens": [...] } }` |
| `POST` | `/receitas/<receita_id>/itens` | `medico` | `{ "descricao_original", "dosagem", "via_administracao", "frequencia", "duracao", "quantidade", "orientacoes" }` | `201`: `{ "message", "item" }` |
| `GET` | `/receitas` | `usuario`, `medico`, `farmacia` | `?status=ativa&paciente_id=...&email=...` | `200`: `{ "receitas": [...] }` |
| `GET` | `/receitas/<receita_id>` | `usuario`, `medico`, `farmacia` | — | `200`: `{ "receita": {...} }` |
| `PATCH` | `/receitas/<receita_id>/status` | `medico`, `farmacia` | `{ "status": "ativa"\|"dispensada"\|"cancelada"\|"expirada" }` | `200`: `{ "message", "receita" }` |
| `PATCH` | `/receitas/itens/<item_id>/status-farmacia` | `farmacia`, `medico` | `{ "status_farmacia": "Aguardando separação" \| "Em separação na farmácia" \| "Disponível para retirada" \| "Entregue ao paciente" }` | `200`: `{ "message", "item", "receita_status" }` |

> Quando todos os itens de uma receita são marcados como `"Entregue ao paciente"`, o back-end muda automaticamente `receita.status` para `"dispensada"`.

---

### 4.5 Documentos, Exames e OCR (`/documentos`) — Perfis: `usuario`, `medico`

| Método | Rota | Formato / Campos | Resposta Esperada |
| :--- | :--- | :--- | :--- |
| `POST` | `/documentos/upload` | **`multipart/form-data`**: `file` (PDF/PNG/JPG, máx. 10MB), `tipo_documento` (`exame`, `atestado`, `receita`, `comprovante`, `outro`), `data_emissao` (`DD/MM/AAAA` ou `YYYY-MM-DD`, opcional), `diagnostico_id` (opcional), `paciente_id` (obrigatório p/ médico) | `201`: `{ "message", "documento" }` |
| `GET` | `/documentos` | `?tipo_documento=...&paciente_id=...` (`paciente_id` obrigatório p/ médico) | `200`: `{ "documentos": [...] }` |
| `GET` | `/documentos/<doc_id>/download` | — | `200`: binário do arquivo (baixar como `Blob`) |
| `POST` | `/documentos/exames` | **`multipart/form-data`**: `titulo`, `data_realizacao`, `file` (opcional), `paciente_id` (se médico)<br>*ou* **JSON**: `{ "titulo", "data_realizacao", "document_id": null }` | `201`: `{ "message", "exame", "documento" }` |
| `GET` | `/documentos/exames` | `?paciente_id=...` (obrigatório p/ médico) | `200`: `{ "exames": [{ ..., "documento", "ultimo_ocr" }] }` |
| `POST` | `/documentos/<doc_id>/ocr` | JSON: `{ "motor_ocr": "Tesseract-OCR v5", "confianca": 98.5, "texto_extraido": "..." }` *(ou `{}` para criar como `pendente`)* | `201`: `{ "message", "ocr" }` |
| `GET` | `/documentos/<doc_id>/ocr` | — | `200`: `{ "processamentos_ocr": [...] }` |

---

### 4.6 Geração e Impressão de PDFs (`/impressao`)

Todas as rotas retornam **`application/pdf`** (use `response.blob()`) com os headers `Content-Disposition`, `X-Document-SHA256` e, se `salvar=true`, `X-Saved-Document-Id`.

| Método | Rota | Perfis | Observações |
| :--- | :--- | :--- | :--- |
| `GET` | `/impressao/receita/<receita_id>?salvar=true\|false` | `usuario`, `medico`, `farmacia` | Se `salvar=true`, salva PDF criptografado em `document` e vincula em `receita.document_id`. |
| `GET` | `/impressao/prontuario?salvar=true\|false` | `usuario` | Gera PDF do prontuário do titular (CNS, CIDs, alergias e receitas recentes). |
| `GET` | `/impressao/prontuario/<paciente_id>?salvar=true\|false` | `medico` | Exige autorização LGPD `prontuario`/`completo`. |
| `GET` | `/impressao/exame/<exame_id>` | `usuario`, `medico` | PDF com dados do exame + último OCR. |
| `GET` | `/impressao/ocr/<ocr_id>` | `usuario`, `medico` | PDF do resultado OCR específico. |
| `GET` | `/impressao/auditoria-rh?categoria=administrativo\|seguranca&limit=100` | `rh` | Somente logs administrativos/segurança (`403` para categorias clínicas). |
| `POST` | `/impressao/gerar` | Todos logados | **Rota unificada** para `solicitarImpressao(entidade, entidadeId)`:<br>`{ "entidade": "receita" \| "receita_itens" \| "prontuario" \| "exame" \| "processamentos_ocr" \| "documentos" \| "relatorio_auditoria_rh", "entidade_id": 123, "salvar": false }` |

---

### 4.7 RH (`/rh`) e Suporte (`/suporte`)

| Método | Rota | Perfis | Payload / Query | Resposta Esperada |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/rh/contas` | `rh` | `?tipo=usuario\|medico\|farmacia\|rh&status=ativo\|inativo` | `200`: `{ "contas": [...], "total": N }` |
| `PATCH` | `/rh/contas/<tipo>/<id>/status` | `rh` | `{ "status": "ativo" \| "inativo" }` | `200`: `{ "message", "conta" }` *(revoga sessões ao inativar)* |
| `GET` | `/rh/auditoria` | `rh` | `?categoria=administrativo\|seguranca&acao=...&limit=50&offset=0` | `200`: `{ "auditoria": [...], "total", "limit", "offset" }` |
| `POST` | `/suporte/chamados` | Público ou logado | `{ "email_contato", "categoria": "acesso"\|"status_farmacia"\|"lgpd_titular"\|"tecnico"\|"outro", "assunto", "mensagem" }` | `201`: `{ "message", "chamado" }` |
| `GET` | `/suporte/chamados` | `usuario`, `rh` | `?status=...&categoria=...` | `200`: `{ "chamados": [...] }` |
| `PATCH` | `/suporte/chamados/<id>` | `rh` | `{ "status": "Aberto"\|"Em atendimento"\|"Resolvido"\|"Encerrado" }` | `200`: `{ "message", "chamado" }` |

---

## 5. Exemplo Pronto de Cliente HTTP + Download de PDF para o `script.js`

Substitua `chamarRotaAPI` e `solicitarImpressao` por um helper centralizado como o abaixo (usando `sessionStorage` apenas para tokens, nunca salvando dados clínicos):

```javascript
const API_BASE = "http://127.0.0.1:5000";

function getAccessToken() {
    return sessionStorage.getItem("access_token");
}

function getRefreshToken() {
    return sessionStorage.getItem("refresh_token");
}

async function renovarAccessToken() {
    const refresh = getRefreshToken();
    if (!refresh) return false;

    const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { Authorization: `Bearer ${refresh}` },
    });
    if (!res.ok) {
        sessionStorage.clear();
        window.location.href = "index.html";
        return false;
    }
    const data = await res.json();
    sessionStorage.setItem("access_token", data.access_token);
    return true;
}

async function apiRequest(rota, { method = "GET", body = null, isFormData = false, auth = true } = {}) {
    const buildHeaders = () => {
        const headers = {};
        if (!isFormData && body !== null) headers["Content-Type"] = "application/json";
        if (auth && getAccessToken()) headers["Authorization"] = `Bearer ${getAccessToken()}`;
        return headers;
    };

    const execute = () =>
        fetch(`${API_BASE}${rota}`, {
            method,
            headers: buildHeaders(),
            body: body === null ? null : isFormData ? body : JSON.stringify(body),
        });

    let res = await execute();
    if (res.status === 401 && auth && (await renovarAccessToken())) {
        res = await execute();
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.description || data.msg || `Erro HTTP ${res.status}`);
    }
    return data;
}

async function solicitarImpressao(entidade, entidadeId = null, salvar = false) {
    const res = await fetch(`${API_BASE}/impressao/gerar`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getAccessToken()}`,
        },
        body: JSON.stringify({ entidade, entidade_id: entidadeId, salvar }),
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.description || err.msg || "Falha ao gerar PDF.");
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
}
```

---

## 6. Como Testar Localmente com o Back-end Rodando

1. Subir a API Flask na pasta `src/`:
   ```powershell
   cd src
   .\.venv\Scripts\flask.exe --app app db upgrade
   .\.venv\Scripts\flask.exe --app app run --debug
   ```
2. *(Opcional, para testar recuperação de senha por e-mail local)* Em outro terminal:
   ```powershell
   cd src
   .\.venv\Scripts\aiosmtpd.exe -n -l localhost:8025
   ```
3. Servir os arquivos `.html` localmente (ex.: extensão **Live Server** no VS Code em `http://127.0.0.1:5500`) — evite abrir via `file://` para não ter restrições de `sessionStorage`/CORS entre páginas.
4. Garantir que existam na tabela `type` os 4 perfis (`usuario`, `medico`, `rh`, `farmacia`) e um usuário inicial de `rh` para cadastrar as demais contas via `cadastro.html`.
