// ==========================================
// VIEWMODEL: SUPORTE E CANAL DPO (LGPD)
// ==========================================

async function carregarChamadosSuporte() {
    const container = document.getElementById("listaChamadosSuporte");
    const aviso = document.getElementById("avisoChamadosSuporte");
    if (!container) return;

    if (!getAccessToken()) {
        if (aviso) aviso.textContent = "Faça login como Paciente ou RH para consultar o histórico dos seus chamados.";
        container.innerHTML = "";
        return;
    }

    try {
        const data = await SuporteModel.listarChamados();
        const chamados = data.chamados || [];
        if (aviso) aviso.textContent = chamados.length ? "" : "Nenhum chamado registrado ainda.";
        container.innerHTML = chamados.map((ch) => `
            <div class="list-item-box">
                <div>
                    <strong>#${escaparHtml(ch.id)} — ${escaparHtml(ch.assunto || "-")}</strong>
                    <span>${escaparHtml(ch.email_contato || "-")} · Categoria: ${escaparHtml(ch.categoria || "-")}</span>
                </div>
                <span class="badge-pill">${escaparHtml(ch.status || "Aberto")}</span>
            </div>
        `).join("");
    } catch {
        if (aviso) aviso.textContent = "A listagem de chamados está disponível para sessões de Paciente ou RH.";
        container.innerHTML = "";
    }
}

async function enviarChamadoSuporte(event) {
    event.preventDefault();
    limparErro("erroSuporte");
    limparSucesso("sucessoSuporte");

    const email_contato = document.getElementById("supEmail").value.trim();
    const categoria = document.getElementById("supCategoria").value;
    const assunto = document.getElementById("supAssunto").value.trim();
    const mensagem = document.getElementById("supMensagem").value.trim();

    if (!validarEmail(email_contato)) {
        exibirErro("erroSuporte", "Informe um e-mail válido para retorno.");
        return;
    }
    if (assunto.length < 4 || mensagem.length < 8) {
        exibirErro("erroSuporte", "Preencha o assunto e descreva sua solicitação com mais detalhes.");
        return;
    }

    const btn = document.getElementById("btnEnviarSuporte");
    if (btn) btn.disabled = true;

    try {
        const data = await SuporteModel.abrirChamado(
            { email_contato, categoria, assunto, mensagem },
            Boolean(getAccessToken())
        );
        event.target.reset();
        exibirSucesso("sucessoSuporte", data.message || "Chamado enviado com sucesso!");
        mostrarToast("Chamado registrado.");
        carregarChamadosSuporte();
    } catch (erro) {
        exibirErro("erroSuporte", erro.message || "Erro ao enviar chamado.");
    } finally {
        if (btn) btn.disabled = false;
    }
}
