// ==========================================
// VIEWMODEL: BOOTSTRAP E ROTEAMENTO DE PÁGINAS
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    aplicarTemaSalvo();

    const pagina = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    const paginasProtegidas = new Set([
        "dashboard.html",
        "prontuario.html",
        "medicamentos.html",
        "exames.html",
        "documentos.html",
        "medico.html",
        "farmacia.html",
        "rh.html"
    ]);

    if (paginasProtegidas.has(pagina) && !getAccessToken()) {
        window.location.href = "index.html";
        return;
    }

    if (getAccessToken()) {
        await carregarUsuarioAtual();
    }

    if (pagina === "dashboard.html" && typeof carregarDashboardPaciente === "function") {
        carregarDashboardPaciente();
    }
    if (pagina === "prontuario.html" && typeof carregarProntuarioPaciente === "function") {
        carregarProntuarioPaciente();
    }
    if (pagina === "medicamentos.html" && typeof carregarMedicamentosPaciente === "function") {
        carregarMedicamentosPaciente();
    }
    if (pagina === "exames.html" && typeof carregarExamesPaciente === "function") {
        carregarExamesPaciente();
    }
    if (pagina === "documentos.html" && typeof carregarDocumentosPaciente === "function") {
        carregarDocumentosPaciente();
    }
    if (pagina === "medico.html" && typeof alternarAbaMedico === "function") {
        alternarAbaMedico("atendimento");
        if (typeof buscarPacientesMedico === "function") buscarPacientesMedico();
    }
    if (pagina === "farmacia.html" && typeof alternarAbaFarmacia === "function") {
        alternarAbaFarmacia("receitas");
    }
    if (pagina === "rh.html" && typeof carregarPaginaRH === "function") {
        carregarPaginaRH();
    }
    if (pagina === "suporte.html" && typeof carregarChamadosSuporte === "function") {
        carregarChamadosSuporte();
    }
});
