// ==========================================
// VIEWMODEL: HELPERS DE INTERFACE, TEMA E CARD DE RECEITA
// ==========================================

let toastTimer = null;

function mostrarToast(mensagem, tipo = "sucesso") {
    let el = document.getElementById("toastNotificacao");
    if (!el) {
        el = document.createElement("div");
        el.id = "toastNotificacao";
        el.className = "toast-notificacao";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        document.body.appendChild(el);
    }
    el.textContent = mensagem;
    el.dataset.tipo = tipo;
    el.classList.add("visivel");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visivel"), 3800);
}

function exibirErro(elementId, mensagem) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = mensagem;
        el.classList.remove("hidden");
    } else {
        mostrarToast(mensagem, "erro");
    }
}

function limparErro(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = "";
        el.classList.add("hidden");
    }
}

function exibirSucesso(elementId, mensagem) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = mensagem;
        el.classList.remove("hidden");
    }
}

function limparSucesso(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = "";
        el.classList.add("hidden");
    }
}

function aplicarTemaSalvo() {
    const temaAtual = localStorage.getItem("temaProntuario") || "dark";
    document.documentElement.setAttribute("data-theme", temaAtual);
    atualizarTextosTema(temaAtual);
}

function alternarTema() {
    const html = document.documentElement;
    const novoTema = html.getAttribute("data-theme") === "light" ? "dark" : "light";
    html.setAttribute("data-theme", novoTema);
    localStorage.setItem("temaProntuario", novoTema);
    atualizarTextosTema(novoTema);
}

function atualizarTextosTema(tema) {
    const labelTema = document.getElementById("themeText");
    if (labelTema) labelTema.textContent = tema === "light" ? "Tema claro" : "Tema escuro";
}

function mostrarSenha(inputId, btn) {
    const input = document.getElementById(inputId);
    const span = btn.querySelector("span");
    if (!input || !span) return;
    if (input.type === "password") {
        input.type = "text";
        span.textContent = "Ocultar";
    } else {
        input.type = "password";
        span.textContent = "Mostrar";
    }
}

function atualizarCabecalhoUsuario(user) {
    if (!user) return;
    const nome = (typeof user === "string" ? user : (user.name || user.nome || extrairEmail(user.email))) || "";
    if (!nome.trim()) return;
    sessionStorage.setItem("user_display_name", nome.trim());
    const avatar = document.getElementById("headerAvatar") || document.querySelector(".user-menu .avatar-circle");
    const nomeSpan = document.getElementById("headerUserName") || document.querySelector(".user-menu span");
    if (avatar) avatar.textContent = nome.trim().charAt(0).toUpperCase();
    if (nomeSpan) nomeSpan.textContent = nome.trim();
}

async function carregarUsuarioAtual() {
    if (!getAccessToken()) return null;
    const nomeSessao = sessionStorage.getItem("user_display_name");
    if (nomeSessao) atualizarCabecalhoUsuario(nomeSessao);

    try {
        const data = await AuthModel.me();
        const user = data.user || data.usuario || data.medico || data.farmacia || data.rh || data;
        usuarioAtualMemoria = user;
        atualizarCabecalhoUsuario(user);
        return user;
    } catch {
        return usuarioAtualMemoria;
    }
}

function redirecionarPorPerfil(tipo) {
    const mapa = {
        usuario: "dashboard.html",
        medico: "medico.html",
        farmacia: "farmacia.html",
        rh: "rh.html"
    };
    window.location.href = mapa[tipo] || "dashboard.html";
}

async function realizarLogout(event) {
    if (event) event.preventDefault();
    try {
        await AuthModel.logout();
    } catch {
        // Ignora falhas de rede ao encerrar sessão local
    } finally {
        limparSessaoLocal();
        window.location.href = "index.html";
    }
}

function renderizarCardReceita(receita, { podeAlterarStatus = false, callbackAtualizacao = null } = {}) {
    const itens = receita.receita_itens || receita.itens || [];
    const medPresc = receita.medico_prescritor || {};
    const medicoBase = medPresc.name || medPresc.nome || receita.medico_nome || "Médico Prescritor";
    const medicoNome = medPresc.crm && medPresc.uf_crm
        ? `${medicoBase} (CRM ${medPresc.crm}-${medPresc.uf_crm})`
        : medicoBase;
    const pacienteNome = receita.paciente?.name || receita.paciente_nome || "";
    const validade = receita.data_validade ? formatarData(receita.data_validade) : "-";
    const receitaTravada = ["dispensada", "cancelada", "expirada"].includes((receita.status || "").toLowerCase());

    const card = document.createElement("section");
    card.className = "card";

    const linhasHtml = itens.length === 0
        ? `<tr><td colspan="4">Nenhum item nesta receita.</td></tr>`
        : itens.map((item) => {
            const statusAtual = item.status_farmacia || "Aguardando separação";
            const controleStatus = podeAlterarStatus && !receitaTravada
                ? `<select class="select-input select-status-farmacia" data-item-id="${item.id}" style="padding: 6px 10px; font-size: 12px;">
                        <option value="Aguardando separação" ${statusAtual === "Aguardando separação" ? "selected" : ""}>Aguardando separação</option>
                        <option value="Em separação na farmácia" ${statusAtual === "Em separação na farmácia" ? "selected" : ""}>Em separação na farmácia</option>
                        <option value="Disponível para retirada" ${statusAtual === "Disponível para retirada" ? "selected" : ""}>Disponível para retirada</option>
                        <option value="Entregue ao paciente" ${statusAtual === "Entregue ao paciente" ? "selected" : ""}>Entregue ao paciente</option>
                   </select>`
                : `<span class="badge-pill">${escaparHtml(statusAtual)}</span>`;

            return `
                <tr>
                    <td>
                        <strong>${escaparHtml(item.descricao_original || item.medicamento || "-")}</strong>
                        <div style="font-size: 12px; color: var(--text-muted);">${escaparHtml(item.dosagem || "")} ${item.orientacoes ? `| ${escaparHtml(item.orientacoes)}` : ""}</div>
                    </td>
                    <td>${escaparHtml(item.via_administracao || "-")} · ${escaparHtml(item.frequencia || "-")} (${escaparHtml(item.duracao || "-")})</td>
                    <td>${escaparHtml(item.quantidade || "-")}</td>
                    <td>${controleStatus}</td>
                </tr>
            `;
        }).join("");

    card.innerHTML = `
        <div class="card-header-between" style="margin-bottom: 14px;">
            <div>
                <h2 class="section-heading" style="margin-bottom: 4px;">Receita #${escaparHtml(receita.id)} ${pacienteNome ? `· ${escaparHtml(pacienteNome)}` : ""}</h2>
                <p class="card-desc">Prescritor: <strong>${escaparHtml(medicoNome)}</strong> · Validade: ${escaparHtml(validade)}</p>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="badge-pill">${escaparHtml(receita.status || "ativa")}</span>
                <button type="button" class="btn-outline-sm btn-imprimir-receita">Imprimir Receita (PDF)</button>
            </div>
        </div>
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Medicamento / Orientações</th>
                        <th>Posologia</th>
                        <th>Quantidade</th>
                        <th>Status na Farmácia</th>
                    </tr>
                </thead>
                <tbody>${linhasHtml}</tbody>
            </table>
        </div>
    `;

    card.querySelector(".btn-imprimir-receita").addEventListener("click", () => {
        abrirPdfDaRota(`/impressao/receita/${receita.id}`);
    });

    if (podeAlterarStatus && !receitaTravada) {
        card.querySelectorAll(".select-status-farmacia").forEach((selectEl) => {
            selectEl.addEventListener("change", async () => {
                const itemId = selectEl.dataset.itemId;
                try {
                    const res = await ReceitaModel.atualizarStatusFarmacia(itemId, selectEl.value);
                    mostrarToast(res.message || `Status atualizado: ${selectEl.value}`);
                    if (callbackAtualizacao) callbackAtualizacao();
                } catch (erro) {
                    mostrarToast(erro.message || "Erro ao atualizar status na farmácia.", "erro");
                }
            });
        });
    }

    return card;
}
