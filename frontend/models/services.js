// ==========================================
// MODEL: SERVIÇOS DE DOMÍNIO (COMUNICAÇÃO COM API MVC)
// ==========================================

const AuthModel = {
    login: (payload) =>
        apiRequest("/auth/login", { method: "POST", auth: false, body: payload }),
    me: () => apiRequest("/auth/me"),
    register: (payload) =>
        apiRequest("/auth/register", { method: "POST", body: payload }),
    recover: (email) =>
        apiRequest("/auth/recover", { method: "POST", auth: false, body: { email } }),
    updatePassword: (payload) =>
        apiRequest("/auth/update_password", { method: "PATCH", auth: false, body: payload }),
    aceitarTermo: (tipo_termo, versao_termo = "1.0") =>
        apiRequest("/auth/aceite_termos", {
            method: "POST",
            body: { tipo_termo, versao_termo }
        }),
    logout: async () => {
        const refresh = getRefreshToken();
        if (!refresh) return;
        await fetch(`${API_BASE}/auth/logout`, {
            method: "POST",
            headers: { Authorization: `Bearer ${refresh}` }
        });
    }
};

const PacienteModel = {
    dashboard: () => apiRequest("/users/dashboard"),
    ficha: () => apiRequest("/users/ficha"),
    buscarProfissionais: (params) =>
        apiRequest(`/users/profissionais?${params.toString()}`),
    listarAutorizacoes: (status = "") =>
        apiRequest(status ? `/users/autorizacoes?status=${encodeURIComponent(status)}` : "/users/autorizacoes"),
    concederAutorizacao: (payload) =>
        apiRequest("/users/autorizacoes", { method: "POST", body: payload }),
    revogarAutorizacao: (id) =>
        apiRequest(`/users/autorizacoes/${id}`, { method: "DELETE" }),
    historico: (limit = 50, offset = 0) =>
        apiRequest(`/users/historico?limit=${limit}&offset=${offset}`)
};

const MedicoModel = {
    listarPacientes: (qs = "") => apiRequest(`/medicos/pacientes${qs}`),
    obterFicha: (pacienteId) => apiRequest(`/medicos/pacientes/${pacienteId}/ficha`),
    salvarFicha: (pacienteId, payload) =>
        apiRequest(`/medicos/pacientes/${pacienteId}/ficha`, {
            method: "PUT",
            body: payload
        }),
    criarDiagnostico: (pacienteId, payload) =>
        apiRequest(`/medicos/pacientes/${pacienteId}/diagnosticos`, {
            method: "POST",
            body: payload
        }),
    atualizarDiagnostico: (pacienteId, diagId, payload) =>
        apiRequest(`/medicos/pacientes/${pacienteId}/diagnosticos/${diagId}`, {
            method: "PATCH",
            body: payload
        }),
    criarAlergia: (pacienteId, payload) =>
        apiRequest(`/medicos/pacientes/${pacienteId}/alergias`, {
            method: "POST",
            body: payload
        }),
    atualizarAlergia: (pacienteId, alergiaId, payload) =>
        apiRequest(`/medicos/pacientes/${pacienteId}/alergias/${alergiaId}`, {
            method: "PATCH",
            body: payload
        })
};

const ReceitaModel = {
    listar: (qs = "") => apiRequest(`/receitas${qs}`),
    criar: (payload) => apiRequest("/receitas", { method: "POST", body: payload }),
    adicionarItem: (receitaId, item) =>
        apiRequest(`/receitas/${receitaId}/itens`, { method: "POST", body: item }),
    atualizarStatusFarmacia: (itemId, status_farmacia) =>
        apiRequest(`/receitas/itens/${itemId}/status-farmacia`, {
            method: "PATCH",
            body: { status_farmacia }
        }),
    listarMedicamentos: (qs = "") => apiRequest(`/receitas/medicamentos${qs}`),
    criarMedicamento: (payload) =>
        apiRequest("/receitas/medicamentos", { method: "POST", body: payload })
};

const DocumentoModel = {
    listar: (qs = "") => apiRequest(`/documentos${qs}`),
    upload: (formData) =>
        apiRequest("/documentos/upload", {
            method: "POST",
            body: formData,
            isFormData: true
        }),
    listarExames: () => apiRequest("/documentos/exames"),
    criarExame: (formData) =>
        apiRequest("/documentos/exames", {
            method: "POST",
            body: formData,
            isFormData: true
        }),
    acionarOcr: (docId, payload = {}) =>
        apiRequest(`/documentos/${docId}/ocr`, { method: "POST", body: payload }),
    listarOcr: (docId) => apiRequest(`/documentos/${docId}/ocr`)
};

const RhModel = {
    listarContas: (qs = "") => apiRequest(`/rh/contas${qs}`),
    alterarStatusConta: (tipo, id, status) =>
        apiRequest(`/rh/contas/${encodeURIComponent(tipo)}/${id}/status`, {
            method: "PATCH",
            body: { status }
        }),
    listarAuditoria: (qs = "") => apiRequest(`/rh/auditoria${qs}`)
};

const SuporteModel = {
    listarChamados: () => apiRequest("/suporte/chamados"),
    abrirChamado: (payload, autenticado) =>
        apiRequest("/suporte/chamados", {
            method: "POST",
            auth: autenticado,
            body: payload
        }),
    atualizarStatus: (id, status) =>
        apiRequest(`/suporte/chamados/${id}`, {
            method: "PATCH",
            body: { status }
        })
};
