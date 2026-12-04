// ==========================================
// VIEWMODEL: ÁREA DO RH (CONTAS, CHAMADOS E AUDITORIA ADMINISTRATIVA)
// ==========================================

function selecionarPerfilRH(perfil) {
    const input = document.getElementById("rhTipoUsuario");
    if (!input) return;
    input.value = perfil;

    const botoes = {
        usuario: document.getElementById("rhBtnUsuario"),
        medico: document.getElementById("rhBtnMedico"),
        farmacia: document.getElementById("rhBtnFarmacia"),
        rh: document.getElementById("rhBtnRH")
    };
    Object.entries(botoes).forEach(([chave, btn]) => {
        if (!btn) return;
        const ativo = chave === perfil;
        btn.classList.toggle("active", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
    });

    document.getElementById("rhCamposMedico")?.classList.toggle("hidden", perfil !== "medico");
    document.getElementById("rhCamposFarmacia")?.classList.toggle("hidden", perfil !== "farmacia");
}

async function registrarUsuarioPeloRH(event) {
    event.preventDefault();
    limparErro("erroRH");
    limparSucesso("sucessoRH");

    try {
        const payload = montarPayloadRegistro({
            complement: document.getElementById("rhTipoUsuario").value,
            name: document.getElementById("rhNome").value,
            email: document.getElementById("rhEmail").value,
            password: document.getElementById("rhSenha").value,
            crm: document.getElementById("rhCrm")?.value,
            ufCrm: document.getElementById("rhUfCrm")?.value,
            especialidade: document.getElementById("rhEspecialidade")?.value,
            crf: document.getElementById("rhCrf")?.value,
            ufCrf: document.getElementById("rhUfCrf")?.value,
            cnpj: document.getElementById("rhCnpj")?.value,
            nomeEstabelecimento: document.getElementById("rhEstabelecimento")?.value
        });

        const data = await AuthModel.register(payload);
        event.target.reset();
        selecionarPerfilRH("usuario");
        exibirSucesso("sucessoRH", data.message || `Usuário cadastrado com sucesso (ID ${data.id}).`);
        mostrarToast("Usuário cadastrado!");
        carregarContasRH();
        carregarAuditoriaRH();
    } catch (erro) {
        exibirErro("erroRH", erro.message || "Erro ao cadastrar usuário.");
    }
}

async function carregarContasRH() {
    const container = document.getElementById("listaUsuariosRH");
    if (!container) return;

    const tipo = document.getElementById("rhFiltroTipoConta")?.value || "";
    const status = document.getElementById("rhFiltroStatusConta")?.value || "";
    const params = new URLSearchParams();
    if (tipo) params.set("tipo", tipo);
    if (status) params.set("status", status);
    const qs = params.toString() ? `?${params.toString()}` : "";

    try {
        const data = await RhModel.listarContas(qs);
        const contas = data.contas || [];
        container.innerHTML = "";

        if (contas.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma conta encontrada</strong><span>Ajuste os filtros ou cadastre uma nova conta acima.</span></div></div>`;
            return;
        }

        contas.forEach((c) => {
            const tipoConta = c.tipo || c.type || "usuario";
            const statusAtual = (c.status || "ativo").toLowerCase();
            const estaAtiva = statusAtual === "ativo" || statusAtual === "ativa";
            const proximoStatus = estaAtiva ? "inativo" : "ativo";

            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(c.name || c.nome || "-")} (${escaparHtml(extrairEmail(c.email))})</strong>
                    <span>Perfil: <strong>${escaparHtml(tipoConta)}</strong> · Status: ${escaparHtml(c.status || "ativo")} · ID: #${escaparHtml(c.id)}</span>
                </div>
                <button type="button" class="btn-outline-sm">${estaAtiva ? "Inativar" : "Ativar"}</button>
            `;
            div.querySelector("button").addEventListener("click", async () => {
                try {
                    await RhModel.alterarStatusConta(tipoConta, c.id, proximoStatus);
                    mostrarToast(`Conta atualizada para ${proximoStatus}.`);
                    carregarContasRH();
                    carregarAuditoriaRH();
                } catch (erro) {
                    mostrarToast(erro.message || "Erro ao alterar status da conta.", "erro");
                }
            });
            container.appendChild(div);
        });
    } catch (erro) {
        exibirErro("erroRH", erro.message || "Erro ao carregar contas.");
    }
}

async function carregarChamadosRH() {
    const container = document.getElementById("listaChamadosRH");
    if (!container) return;

    try {
        const data = await SuporteModel.listarChamados();
        const chamados = data.chamados || [];
        container.innerHTML = "";

        if (chamados.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum chamado aberto</strong><span>Novos chamados de suporte aparecerão aqui.</span></div></div>`;
            return;
        }

        chamados.forEach((ch) => {
            const statusAtual = ch.status || "Aberto";
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>#${escaparHtml(ch.id)} — ${escaparHtml(ch.assunto || "-")}</strong>
                    <span>${escaparHtml(ch.email_contato || "-")} · Categoria: ${escaparHtml(ch.categoria || "-")} · ${escaparHtml(ch.mensagem || "")}</span>
                </div>
                <select class="select-input" style="width: auto; padding: 6px 10px; font-size: 12px;">
                    <option value="Aberto" ${statusAtual === "Aberto" ? "selected" : ""}>Aberto</option>
                    <option value="Em atendimento" ${statusAtual === "Em atendimento" ? "selected" : ""}>Em atendimento</option>
                    <option value="Resolvido" ${statusAtual === "Resolvido" ? "selected" : ""}>Resolvido</option>
                    <option value="Encerrado" ${statusAtual === "Encerrado" ? "selected" : ""}>Encerrado</option>
                </select>
            `;
            const select = div.querySelector("select");
            select.addEventListener("change", async () => {
                try {
                    await SuporteModel.atualizarStatus(ch.id, select.value);
                    mostrarToast(`Chamado #${ch.id} marcado como "${select.value}".`);
                } catch (erro) {
                    mostrarToast(erro.message || "Erro ao atualizar chamado.", "erro");
                }
            });
            container.appendChild(div);
        });
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Erro ao carregar chamados</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

async function carregarAuditoriaRH() {
    const tbody = document.getElementById("tabelaAuditoriaRH");
    if (!tbody) return;

    const categoria = document.getElementById("rhFiltroCategoriaAuditoria")?.value || "";
    const qs = categoria ? `?categoria=${encodeURIComponent(categoria)}&limit=50` : "?limit=50";

    try {
        const data = await RhModel.listarAuditoria(qs);
        const eventos = data.auditoria || [];
        tbody.innerHTML = "";

        if (eventos.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6">Nenhum evento de auditoria encontrado.</td></tr>`;
            return;
        }

        eventos.forEach((ev) => {
            const entidadeNome = ev.entidade_nome || ev.entidade || "-";
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>#${escaparHtml(ev.id)}</td>
                <td><span class="badge-pill">${escaparHtml(ev.categoria || "-")}</span></td>
                <td><strong>${escaparHtml(ev.acao || "-")}</strong></td>
                <td>${escaparHtml(entidadeNome)} ${ev.entidade_id ? `(#${escaparHtml(ev.entidade_id)})` : ""}</td>
                <td>${escaparHtml(formatarDataHora(ev.data_hora || ev.criado_em))}</td>
                <td>${escaparHtml(ev.detalhes || ev.descricao || "-")}</td>
            `;
            tbody.appendChild(tr);
        });
    } catch (erro) {
        tbody.innerHTML = `<tr><td colspan="6">${escaparHtml(erro.message || "Erro ao carregar auditoria.")}</td></tr>`;
    }
}

function imprimirAuditoriaRH() {
    const categoria = document.getElementById("rhFiltroCategoriaAuditoria")?.value || "";
    const qs = categoria ? `?categoria=${encodeURIComponent(categoria)}&limit=100` : "?limit=100";
    abrirPdfDaRota(`/impressao/auditoria-rh${qs}`);
}

function carregarPaginaRH() {
    carregarContasRH();
    carregarChamadosRH();
    carregarAuditoriaRH();
}
