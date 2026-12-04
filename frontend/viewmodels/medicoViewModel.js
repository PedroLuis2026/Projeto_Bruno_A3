// ==========================================
// VIEWMODEL: ÁREA DO MÉDICO (PACIENTES, FICHA, CID-10, ALERGIAS E RECEITAS)
// ==========================================

let medPacienteAtual = null;
let medReceitasAtuais = [];

function alternarAbaMedico(aba, event) {
    if (event) event.preventDefault();

    const abas = {
        atendimento: {
            el: document.getElementById("abaMedAtendimento"),
            nav: document.getElementById("navMedAtendimento"),
            titulo: "Atendimento e Pacientes"
        },
        ficha: {
            el: document.getElementById("abaMedFicha"),
            nav: document.getElementById("navMedFicha"),
            titulo: "Ficha, CID-10 e Alergias"
        },
        receitas: {
            el: document.getElementById("abaMedReceitas"),
            nav: document.getElementById("navMedReceitas"),
            titulo: "Receitas e Farmácia"
        }
    };

    Object.entries(abas).forEach(([chave, cfg]) => {
        if (cfg.el) cfg.el.classList.toggle("hidden", chave !== aba);
        if (cfg.nav) cfg.nav.classList.toggle("active", chave === aba);
    });

    const breadcrumb = document.getElementById("medBreadcrumbAtual");
    if (breadcrumb && abas[aba]) breadcrumb.textContent = abas[aba].titulo;

    const temPaciente = Boolean(document.getElementById("medPacienteId")?.value);
    document.getElementById("avisoSemPacienteFicha")?.classList.toggle("hidden", temPaciente);
    document.getElementById("conteudoFichaMedico")?.classList.toggle("hidden", !temPaciente);
    document.getElementById("avisoSemPacienteReceitas")?.classList.toggle("hidden", temPaciente);
    document.getElementById("conteudoReceitasMedico")?.classList.toggle("hidden", !temPaciente);
}

async function buscarPacientesMedico(event) {
    if (event) event.preventDefault();
    limparErro("erroMedico");
    limparSucesso("avisoAutorizacaoMedico");

    const tipo = document.getElementById("buscaMedicoTipo")?.value || "email";
    const valor = document.getElementById("buscaMedicoValor")?.value.trim() || "";
    const qs = valor ? `?${encodeURIComponent(tipo)}=${encodeURIComponent(valor)}` : "";
    const container = document.getElementById("listaPacientesMedico");
    if (!container) return;

    try {
        const data = await MedicoModel.listarPacientes(qs);
        const pacientes = data.pacientes || [];
        container.innerHTML = "";

        if (pacientes.length === 0) {
            exibirSucesso(
                "avisoAutorizacaoMedico",
                "Nenhum paciente autorizado encontrado. Pela LGPD, o paciente precisa conceder autorização ao seu CRM em 'Meu Prontuário'."
            );
            return;
        }

        pacientes.forEach((pac) => {
            const escopos = Array.isArray(pac.escopos_autorizados)
                ? pac.escopos_autorizados.join(", ")
                : (pac.escopos_autorizados || "-");
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(pac.name || pac.nome || `Paciente #${pac.id}`)}</strong>
                    <span>${escaparHtml(extrairEmail(pac.email))} · Status: ${escaparHtml(pac.status || "ativo")} · Escopos: ${escaparHtml(escopos)}</span>
                </div>
                <button type="button" class="btn-primary">Abrir Prontuário</button>
            `;
            div.querySelector("button").addEventListener("click", () => selecionarPacienteMedico(pac));
            container.appendChild(div);
        });
    } catch (erro) {
        if (erro.status === 403) {
            exibirErro("erroMedico", "Acesso bloqueado pela LGPD: solicite ao paciente que conceda autorização ao seu CRM em 'Meu Prontuário'.");
        } else {
            exibirErro("erroMedico", erro.message || "Erro ao buscar pacientes.");
        }
    }
}

async function selecionarPacienteMedico(paciente) {
    medPacienteAtual = paciente;
    document.getElementById("medPacienteId").value = paciente.id;
    document.getElementById("medPacienteNome").textContent = paciente.name || paciente.nome || `Paciente #${paciente.id}`;
    document.getElementById("medPacienteEmail").textContent = extrairEmail(paciente.email) || "-";
    const escopos = Array.isArray(paciente.escopos_autorizados)
        ? paciente.escopos_autorizados.join(", ")
        : (paciente.escopos_autorizados || "-");
    document.getElementById("medPacienteEscopos").textContent = escopos;
    document.getElementById("bannerPacienteSelecionadoMedico")?.classList.remove("hidden");

    alternarAbaMedico("ficha");
    await recarregarPacienteSelecionadoMedico();
}

async function recarregarPacienteSelecionadoMedico() {
    const pacienteId = document.getElementById("medPacienteId")?.value;
    if (!pacienteId) return;
    limparErro("erroMedico");

    try {
        const fichaData = await MedicoModel.obterFicha(pacienteId);
        const ficha = fichaData.ficha_medica || {};
        document.getElementById("medFichaCns").value = ficha.cns || "";
        document.getElementById("medFichaTipoSanguineo").value = ficha.tipo_sanguineo || "";

        renderizarDiagnosticosMedico(pacienteId, fichaData.diagnosticos || []);
        renderizarAlergiasMedico(pacienteId, fichaData.alergias || []);
    } catch (erro) {
        if (erro.status === 403) {
            exibirErro("erroMedico", "Sem permissão para a ficha clínica deste paciente. Peça ao paciente que autorize o escopo 'prontuario' ou 'completo' em Meu Prontuário.");
        } else {
            exibirErro("erroMedico", erro.message || "Erro ao carregar ficha clínica.");
        }
    }

    try {
        const recData = await ReceitaModel.listar(`?paciente_id=${pacienteId}`);
        medReceitasAtuais = recData.receitas || [];
        renderizarReceitasMedico();
    } catch (erro) {
        const lista = document.getElementById("listaReceitasMedico");
        if (lista) {
            lista.innerHTML = `<div class="list-item-box"><div><strong>Receitas indisponíveis</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
        }
    }
}

function renderizarDiagnosticosMedico(pacienteId, lista) {
    const container = document.getElementById("medListaDiagnosticos");
    container.innerHTML = "";
    if (lista.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum diagnóstico</strong><span>Adicione abaixo um novo CID-10.</span></div></div>`;
        return;
    }
    lista.forEach((d) => {
        const ativo = d.ativo !== false;
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(d.cid_codigo)} — ${escaparHtml(d.descricao)}</strong>
                <span>${escaparHtml(d.observacoes || "Sem observações")} · Status: ${ativo ? "Ativo" : "Inativo"}</span>
            </div>
            <button type="button" class="btn-outline-sm">${ativo ? "Inativar" : "Reativar"}</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            try {
                await MedicoModel.atualizarDiagnostico(pacienteId, d.id, { ativo: !ativo });
                mostrarToast("Diagnóstico atualizado.");
                recarregarPacienteSelecionadoMedico();
            } catch (erro) {
                mostrarToast(erro.message || "Erro ao atualizar diagnóstico.", "erro");
            }
        });
        container.appendChild(div);
    });
}

function renderizarAlergiasMedico(pacienteId, lista) {
    const container = document.getElementById("medListaAlergias");
    container.innerHTML = "";
    if (lista.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma alergia registrada</strong><span>Adicione abaixo caso o paciente possua alergias.</span></div></div>`;
        return;
    }
    lista.forEach((a) => {
        const ativa = a.ativa !== false;
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(a.substancia)} (${escaparHtml(a.gravidade || "-")})</strong>
                <span>${escaparHtml(a.observacoes || "Sem observações")} · Status: ${ativa ? "Ativa" : "Inativa"}</span>
            </div>
            <button type="button" class="btn-outline-sm">${ativa ? "Inativar" : "Reativar"}</button>
        `;
        div.querySelector("button").addEventListener("click", async () => {
            try {
                await MedicoModel.atualizarAlergia(pacienteId, a.id, { ativa: !ativa });
                mostrarToast("Alergia atualizada.");
                recarregarPacienteSelecionadoMedico();
            } catch (erro) {
                mostrarToast(erro.message || "Erro ao atualizar alergia.", "erro");
            }
        });
        container.appendChild(div);
    });
}

async function salvarFichaPacienteMedico(event) {
    event.preventDefault();
    const pacienteId = document.getElementById("medPacienteId").value;
    const cns = document.getElementById("medFichaCns").value.replace(/\D/g, "");
    const tipoSanguineo = document.getElementById("medFichaTipoSanguineo").value;

    if (cns && cns.length !== 15) {
        mostrarToast("O Cartão SUS (CNS) deve ter exatamente 15 dígitos.", "erro");
        return;
    }

    try {
        await MedicoModel.salvarFicha(pacienteId, {
            cns: cns || null,
            tipo_sanguineo: tipoSanguineo || null
        });
        mostrarToast("Ficha médica salva com sucesso.");
        recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao salvar ficha médica.", "erro");
    }
}

async function adicionarDiagnosticoMedico(event) {
    event.preventDefault();
    const pacienteId = document.getElementById("medPacienteId").value;
    const cid_codigo = document.getElementById("medDiagCid").value.trim().toUpperCase();
    const descricao = document.getElementById("medDiagDescricao").value.trim();
    const observacoes = document.getElementById("medDiagObs").value.trim();

    if (!cid_codigo || !descricao) {
        mostrarToast("Informe o código CID-10 e a descrição.", "erro");
        return;
    }

    try {
        await MedicoModel.criarDiagnostico(pacienteId, { cid_codigo, descricao, observacoes });
        event.target.reset();
        mostrarToast("Diagnóstico adicionado.");
        recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao adicionar diagnóstico.", "erro");
    }
}

async function adicionarAlergiaMedico(event) {
    event.preventDefault();
    const pacienteId = document.getElementById("medPacienteId").value;
    const substancia = document.getElementById("medAlergSubstancia").value.trim();
    const gravidade = document.getElementById("medAlergGravidade").value;
    const observacoes = document.getElementById("medAlergObs").value.trim();

    if (!substancia) {
        mostrarToast("Informe a substância.", "erro");
        return;
    }

    try {
        await MedicoModel.criarAlergia(pacienteId, { substancia, gravidade, observacoes });
        event.target.reset();
        mostrarToast("Alergia registrada.");
        recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao adicionar alergia.", "erro");
    }
}

function atualizarDestinoReceitaMedico() {
    const destino = document.getElementById("medReceitaDestino")?.value;
    document.getElementById("grupoValidadeReceita")?.classList.toggle("hidden", destino !== "nova");
}

function renderizarReceitasMedico() {
    const selectDestino = document.getElementById("medReceitaDestino");
    if (selectDestino) {
        const ativas = medReceitasAtuais.filter((r) => (r.status || "ativa") === "ativa");
        selectDestino.innerHTML = `<option value="nova">Criar Nova Receita</option>` + ativas.map((r) =>
            `<option value="${r.id}">Adicionar item à Receita #${r.id}</option>`
        ).join("");
        atualizarDestinoReceitaMedico();
    }

    const container = document.getElementById("listaReceitasMedico");
    if (!container) return;
    container.innerHTML = "";

    if (medReceitasAtuais.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma receita emitida</strong><span>Use o formulário acima para criar a primeira receita do paciente.</span></div></div>`;
        return;
    }

    medReceitasAtuais.forEach((rec) => {
        container.appendChild(renderizarCardReceita(rec, {
            podeAlterarStatus: true,
            callbackAtualizacao: recarregarPacienteSelecionadoMedico
        }));
    });
}

async function prescreverReceitaMedico(event) {
    event.preventDefault();
    const pacienteId = Number(document.getElementById("medPacienteId").value);
    const destino = document.getElementById("medReceitaDestino").value;

    const item = {
        descricao_original: document.getElementById("medRecDescricao").value.trim(),
        dosagem: document.getElementById("medRecDosagem").value.trim(),
        via_administracao: document.getElementById("medRecVia").value.trim(),
        frequencia: document.getElementById("medRecFreq").value.trim(),
        duracao: document.getElementById("medRecDuracao").value.trim(),
        quantidade: document.getElementById("medRecQtd").value.trim(),
        orientacoes: document.getElementById("medRecOrientacoes").value.trim() || "Sem orientações adicionais",
        medicamento_id: null
    };

    if (
        !item.descricao_original ||
        !item.dosagem ||
        !item.via_administracao ||
        !item.frequencia ||
        !item.duracao ||
        !item.quantidade
    ) {
        mostrarToast("Preencha medicamento, dosagem, via, frequência, duração e quantidade.", "erro");
        return;
    }

    try {
        if (destino === "nova") {
            const validadeDias = Number(document.getElementById("medRecValidade").value) || 15;
            if (validadeDias < 1 || validadeDias > 180) {
                mostrarToast("A validade da receita deve estar entre 1 e 180 dias.", "erro");
                return;
            }
            await ReceitaModel.criar({
                paciente_id: pacienteId,
                validade_dias: validadeDias,
                itens: [item]
            });
            mostrarToast("Nova receita criada com sucesso!");
        } else {
            await ReceitaModel.adicionarItem(destino, item);
            mostrarToast(`Item adicionado à Receita #${destino}.`);
        }
        event.target.reset();
        await recarregarPacienteSelecionadoMedico();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao salvar prescrição.", "erro");
    }
}

function imprimirProntuarioPacienteMedico() {
    const pacienteId = document.getElementById("medPacienteId")?.value;
    if (!pacienteId) return;
    abrirPdfDaRota(`/impressao/prontuario/${pacienteId}`);
}
