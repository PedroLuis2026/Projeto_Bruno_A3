// ==========================================
// VIEWMODEL: ÁREA DO PACIENTE (DASHBOARD, PRONTUÁRIO, RECEITAS, EXAMES, DOCUMENTOS)
// ==========================================

function alternarVisibilidadeCns() {
    if (!cnsAtualMemoria) return;
    cnsVisivel = !cnsVisivel;
    const span = document.getElementById("prontCns");
    const btn = document.getElementById("btnToggleCns");
    if (span) span.textContent = cnsVisivel ? cnsAtualMemoria : mascararCns(cnsAtualMemoria);
    if (btn) btn.textContent = cnsVisivel ? "Ocultar" : "Mostrar";
}

async function carregarDashboardPaciente() {
    const campoStatus = document.getElementById("campoStatusFarmacia");
    if (!campoStatus) return;

    try {
        const data = await PacienteModel.dashboard();
        const conta = data.conta || {};
        const resumo = data.resumo || {};
        const autorizacoes = data.autorizacoes_ativas || [];

        if (conta.name || conta.nome) atualizarCabecalhoUsuario(conta);

        const saudacao = document.getElementById("dashSaudacao");
        if (saudacao && (conta.name || usuarioAtualMemoria?.name)) {
            saudacao.textContent = `Olá, ${conta.name || usuarioAtualMemoria.name}!`;
        }
        const statusConta = document.getElementById("dashStatusConta");
        if (statusConta) statusConta.textContent = `Conta: ${conta.status || "ativa"}`;

        campoStatus.textContent = resumo.status_farmacia_atual || "Nenhuma prescrição pendente";

        document.getElementById("tituloMedicamentos").textContent = `${resumo.receitas_ativas ?? 0} receita(s) ativa(s)`;
        document.getElementById("descMedicamentos").textContent = `${resumo.itens_prescritos ?? 0} item(ns) prescrito(s) no total.`;

        document.getElementById("tituloExames").textContent = `${resumo.exames_registrados ?? 0} exame(s)`;
        document.getElementById("descExames").textContent = `${resumo.processamentos_ocr ?? 0} processamento(s) OCR concluído(s)/registrado(s).`;

        document.getElementById("tituloDocumentos").textContent = `${resumo.documentos_arquivados ?? 0} documento(s)`;
        document.getElementById("descDocumentos").textContent = "Arquivos criptografados disponíveis para download.";

        const totalAut = resumo.autorizacoes_ativas_total ?? autorizacoes.length;
        document.getElementById("tituloAutorizacoes").textContent = `${totalAut} autorização(ões) ativa(s)`;
        document.getElementById("statusAutorizacao").textContent = totalAut > 0
            ? "Você controla o escopo de cada acesso em Meu Prontuário."
            : "Nenhum profissional autorizado no momento.";

        const listaEl = document.getElementById("listaAutorizacoesDashboard");
        if (listaEl) {
            listaEl.innerHTML = "";
            if (autorizacoes.length === 0) {
                listaEl.innerHTML = `<div class="list-item-box"><div><strong>Nenhum profissional autorizado</strong><span>Vá em "Meu prontuário" para autorizar seu médico (CRM) ou farmácia (CRF).</span></div></div>`;
            } else {
                autorizacoes.forEach((aut) => {
                    const dest = aut.destinatario || {};
                    const tipoDest = dest.tipo || (aut.farmacia_id ? "farmacia" : "medico");
                    const tipoLabel = tipoDest === "farmacia" ? "Farmácia" : "Médico";
                    const baseNome = dest.name || aut.profissional_nome || aut.medico_nome || aut.farmacia_nome || aut.nome || "Profissional";
                    const nomeProf = dest.estabelecimento ? `${baseNome} — ${dest.estabelecimento}` : baseNome;
                    const registro = dest.registro || aut.registro || (aut.crm ? `CRM ${aut.crm}-${aut.uf_crm || ""}` : aut.crf ? `CRF ${aut.crf}-${aut.uf_crf || ""}` : "");
                    const div = document.createElement("div");
                    div.className = "list-item-box";
                    div.innerHTML = `
                        <div>
                            <strong>${escaparHtml(nomeProf)} (${tipoLabel})</strong>
                            <span>${registro ? `${escaparHtml(registro)} · ` : ""}Escopo: ${escaparHtml(aut.escopo || "-")}</span>
                        </div>
                        <span class="badge-pill">${escaparHtml(aut.status || "ativa")}</span>
                    `;
                    listaEl.appendChild(div);
                });
            }
        }
    } catch (erro) {
        exibirErro("erroDashboard", erro.message || "Erro ao carregar o resumo do paciente.");
    }
}

function atualizarCamposAutorizacao() {
    const tipo = document.getElementById("autTipoProfissional")?.value || "medico";
    const escopoEl = document.getElementById("autEscopo");
    const labelEl = document.getElementById("labelAutRegistro");
    if (!escopoEl) return;

    if (tipo === "farmacia") {
        if (labelEl) labelEl.textContent = "CRF (apenas números)";
        escopoEl.innerHTML = `<option value="receitas">Somente Receitas (obrigatório para farmácia)</option>`;
    } else {
        if (labelEl) labelEl.textContent = "CRM (apenas números)";
        escopoEl.innerHTML = `
            <option value="completo">Completo (prontuário, receitas, exames e documentos)</option>
            <option value="prontuario">Somente Prontuário</option>
            <option value="receitas">Somente Receitas</option>
            <option value="exames">Somente Exames</option>
            <option value="documentos">Somente Documentos</option>
        `;
    }
}

async function carregarProntuarioPaciente() {
    if (!document.getElementById("listaProfissionais")) return;
    limparErro("erroProntuario");
    atualizarCamposAutorizacao();

    try {
        const [fichaData, autData] = await Promise.all([
            PacienteModel.ficha(),
            PacienteModel.listarAutorizacoes("ativa")
        ]);

        const pac = fichaData.paciente || usuarioAtualMemoria || {};
        const ficha = fichaData.ficha_medica || null;
        const diagnosticos = fichaData.diagnosticos || [];
        const alergias = fichaData.alergias || [];

        if (pac.name || pac.nome) atualizarCabecalhoUsuario(pac);

        document.getElementById("prontNome").textContent = pac.name || pac.nome || "-";
        document.getElementById("prontEmail").textContent = extrairEmail(pac.email) || "-";
        document.getElementById("prontStatus").textContent = pac.status || "ativo";
        cnsAtualMemoria = ficha?.cns || "";
        cnsVisivel = false;
        document.getElementById("prontCns").textContent = cnsAtualMemoria
            ? mascararCns(cnsAtualMemoria)
            : "Não cadastrado";
        const btnCns = document.getElementById("btnToggleCns");
        if (btnCns) {
            btnCns.textContent = "Mostrar";
            btnCns.classList.toggle("hidden", !cnsAtualMemoria);
        }
        document.getElementById("prontTipoSanguineo").textContent = ficha?.tipo_sanguineo || "Não informado";

        const doencasEl = document.getElementById("listaDoencas");
        doencasEl.innerHTML = diagnosticos.length === 0
            ? `<div class="list-item-box"><div><strong>Nenhum diagnóstico registrado</strong><span>Apenas médicos autorizados podem registrar diagnósticos (CID-10).</span></div></div>`
            : diagnosticos.map((d) => `
                <div class="list-item-box">
                    <div>
                        <strong>${escaparHtml(d.cid_codigo || "CID")} — ${escaparHtml(d.descricao || "")}</strong>
                        <span>${escaparHtml(d.observacoes || "Sem observações")}</span>
                    </div>
                    <span class="badge-pill">${d.ativo === false ? "Inativo" : "Ativo"}</span>
                </div>
            `).join("");

        const alergiasEl = document.getElementById("listaAlergias");
        alergiasEl.innerHTML = alergias.length === 0
            ? `<div class="list-item-box"><div><strong>Nenhuma alergia registrada</strong><span>Sem restrições medicamentosas cadastradas.</span></div></div>`
            : alergias.map((a) => `
                <div class="list-item-box">
                    <div>
                        <strong>${escaparHtml(a.substancia || "")}</strong>
                        <span>Gravidade: ${escaparHtml(a.gravidade || "-")} ${a.observacoes ? "| " + escaparHtml(a.observacoes) : ""}</span>
                    </div>
                    <span class="badge-pill">${a.ativa === false ? "Inativa" : "Ativa"}</span>
                </div>
            `).join("");

        renderizarListaAutorizacoesPaciente(autData.autorizacoes || []);
        carregarHistoricoPaciente();
    } catch (erro) {
        exibirErro("erroProntuario", erro.message || "Erro ao carregar seu prontuário.");
    }
}

function renderizarListaAutorizacoesPaciente(autorizacoes) {
    const container = document.getElementById("listaProfissionais");
    if (!container) return;
    container.innerHTML = "";

    if (autorizacoes.length === 0) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Nenhuma autorização ativa</strong><span>Use o formulário abaixo para autorizar seu médico ou farmácia.</span></div></div>`;
        return;
    }

    autorizacoes.forEach((aut) => {
        const dest = aut.destinatario || {};
        const tipoDest = dest.tipo || aut.tipo || (aut.farmacia_id ? "farmacia" : "medico");
        const tipoLabel = tipoDest === "farmacia" ? "Farmácia" : "Médico";
        const baseNome = dest.name || aut.profissional_nome || aut.medico_nome || aut.farmacia_nome || aut.nome || `Profissional #${dest.id || aut.medico_id || aut.farmacia_id || aut.id}`;
        const nomeProf = dest.estabelecimento ? `${baseNome} — ${dest.estabelecimento}` : baseNome;
        const registro = dest.registro || aut.registro || (aut.crm ? `CRM ${aut.crm}-${aut.uf_crm || ""}` : aut.crf ? `CRF ${aut.crf}-${aut.uf_crf || ""}` : "");
        const extra = dest.especialidade ? ` · ${dest.especialidade}` : "";
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(nomeProf)} (${tipoLabel})</strong>
                <span>${registro ? `${escaparHtml(registro)}${escaparHtml(extra)} · ` : ""}Escopo: <strong>${escaparHtml(aut.escopo || "-")}</strong>${aut.expira_em ? ` · Expira: ${escaparHtml(formatarDataHora(aut.expira_em))}` : ""}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="revogarAutorizacao(${aut.id})">Revogar acesso</button>
        `;
        container.appendChild(div);
    });
}

async function buscarProfissionaisParaAutorizar(event) {
    event.preventDefault();
    const tipo = document.getElementById("buscaProfTipo").value;
    const q = document.getElementById("buscaProfQuery").value.trim();
    const container = document.getElementById("resultadoBuscaProfissionais");
    container.innerHTML = `<div class="list-item-box"><div><span>Buscando...</span></div></div>`;

    try {
        const params = new URLSearchParams({ tipo });
        if (q) params.set("q", q);
        const data = await PacienteModel.buscarProfissionais(params);
        const lista = data.profissionais || [];

        if (lista.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum profissional encontrado</strong><span>Verifique o nome ou número de registro informado.</span></div></div>`;
            return;
        }

        container.innerHTML = "";
        lista.forEach((prof) => {
            const regNum = prof.crm || prof.crf || (prof.registro ? String(prof.registro).replace(/\D/g, "") : "");
            const uf = prof.uf_crm || prof.uf_crf || prof.uf || "";
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(prof.name || prof.nome || "Profissional")}</strong>
                    <span>${escaparHtml(prof.tipo || tipo)} · ${escaparHtml(prof.registro || `${regNum}-${uf}`)} ${prof.especialidade ? `· ${escaparHtml(prof.especialidade)}` : ""} ${prof.nome_estabelecimento ? `· ${escaparHtml(prof.nome_estabelecimento)}` : ""}</span>
                </div>
                <button type="button" class="btn-outline-sm">Selecionar</button>
            `;
            div.querySelector("button").addEventListener("click", () => {
                document.getElementById("autTipoProfissional").value = prof.tipo || tipo;
                atualizarCamposAutorizacao();
                document.getElementById("autRegistro").value = regNum;
                document.getElementById("autUf").value = uf;
                mostrarToast("Profissional selecionado no formulário abaixo.");
            });
            container.appendChild(div);
        });
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Erro na busca</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

async function autorizarProfissional(event) {
    event.preventDefault();
    limparErro("erroAutorizacao");

    const tipo = document.getElementById("autTipoProfissional").value;
    const escopo = tipo === "farmacia" ? "receitas" : document.getElementById("autEscopo").value;
    const registro = document.getElementById("autRegistro").value.replace(/\D/g, "");
    const uf = document.getElementById("autUf").value.trim().toUpperCase();
    const expiraData = document.getElementById("autExpiraEm").value;

    if (registro.length < 4 || !/^[A-Z]{2}$/.test(uf)) {
        exibirErro("erroAutorizacao", "Informe o número de registro (somente dígitos) e a UF com 2 letras.");
        return;
    }

    const payload = tipo === "farmacia"
        ? { crf: registro, uf_crf: uf, escopo: "receitas" }
        : { crm: registro, uf_crm: uf, escopo };

    if (expiraData) {
        payload.expira_em = `${expiraData}T23:59:59Z`;
    }

    try {
        await PacienteModel.concederAutorizacao(payload);
        event.target.reset();
        atualizarCamposAutorizacao();
        mostrarToast("Autorização concedida com sucesso.");
        carregarProntuarioPaciente();
    } catch (erro) {
        exibirErro("erroAutorizacao", erro.message || "Não foi possível conceder a autorização.");
    }
}

async function revogarAutorizacao(id) {
    try {
        await PacienteModel.revogarAutorizacao(id);
        mostrarToast("Autorização revogada.");
        carregarProntuarioPaciente();
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao revogar autorização.", "erro");
    }
}

async function carregarHistoricoPaciente() {
    const container = document.getElementById("listaHistoricoAcessos");
    if (!container) return;

    try {
        const data = await PacienteModel.historico(50, 0);
        const eventos = data.historico || [];
        if (eventos.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum acesso registrado ainda</strong><span>Qualquer consulta ou alteração nos seus dados aparecerá aqui.</span></div></div>`;
            return;
        }
        container.innerHTML = eventos.map((ev) => {
            const entidadeNome = ev.entidade_nome || ev.entidade || "";
            const autorLabel = ev.author
                ? `${ev.author.name} (${ev.author.type})`
                : "Sistema";
            return `
            <div class="list-item-box">
                <div>
                    <strong>${escaparHtml(ev.acao || ev.evento || "ACESSO")}</strong>
                    <span>Por: <strong>${escaparHtml(autorLabel)}</strong> · ${escaparHtml(ev.detalhes || ev.descricao || "")}${entidadeNome ? ` · Entidade: ${escaparHtml(entidadeNome)}` : ""}</span>
                </div>
                <span class="badge-pill">${escaparHtml(formatarDataHora(ev.data_hora || ev.criado_em))}</span>
            </div>
        `;
        }).join("");
    } catch (erro) {
        container.innerHTML = `<div class="list-item-box"><div><strong>Não foi possível carregar o histórico</strong><span>${escaparHtml(erro.message)}</span></div></div>`;
    }
}

function imprimirProntuario() {
    abrirPdfDaRota("/impressao/prontuario");
}

async function carregarMedicamentosPaciente() {
    const container = document.getElementById("listaReceitasPage");
    if (!container) return;
    limparErro("erroMedicamentos");

    const status = document.getElementById("filtroStatusReceita")?.value || "";
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";

    try {
        const data = await ReceitaModel.listar(qs);
        const receitas = data.receitas || [];
        container.innerHTML = "";

        if (receitas.length === 0) {
            container.innerHTML = `<section class="card"><strong>Nenhuma receita encontrada</strong><p class="card-desc" style="margin-top: 6px;">Quando um médico autorizado emitir uma prescrição, ela aparecerá aqui.</p></section>`;
            return;
        }

        receitas.forEach((rec) => container.appendChild(renderizarCardReceita(rec)));
    } catch (erro) {
        exibirErro("erroMedicamentos", erro.message || "Erro ao carregar receitas.");
    }
}

async function carregarExamesPaciente() {
    const container = document.getElementById("listaExamesPage");
    if (!container) return;
    limparErro("erroExames");

    try {
        const data = await DocumentoModel.listarExames();
        const exames = data.exames || [];
        container.innerHTML = "";

        if (exames.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum exame cadastrado</strong><span>Use o formulário ao lado para enviar seu primeiro exame.</span></div></div>`;
            return;
        }

        exames.forEach((ex) => {
            const doc = ex.documento || null;
            const ocr = ex.ultimo_ocr || null;
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(ex.titulo || "Exame")}</strong>
                    <span>Data: ${escaparHtml(formatarData(ex.data_realizacao))} ${doc ? `| Arquivo: ${escaparHtml(doc.nome_arquivo || `#${doc.id}`)}` : "| Sem anexo"} ${ocr ? `| OCR: ${escaparHtml(ocr.status)} (${escaparHtml(ocr.motor_ocr || "-")})` : ""}</span>
                </div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                    ${doc ? `<button type="button" class="btn-outline-sm" onclick="acionarOcrDocumento(${doc.id})">Acionar OCR</button>` : ""}
                    ${doc ? `<button type="button" class="btn-outline-sm" onclick="verOcrDocumento(${doc.id})">Ver OCR</button>` : ""}
                    <button type="button" class="btn-outline-sm" onclick="abrirPdfDaRota('/impressao/exame/${ex.id}')">PDF</button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (erro) {
        exibirErro("erroExames", erro.message || "Erro ao carregar exames.");
    }
}

async function adicionarExame(event) {
    event.preventDefault();
    limparErro("erroExames");

    const titulo = document.getElementById("exaTitulo").value.trim();
    const dataRealizacao = document.getElementById("exaData").value;
    const arquivo = document.getElementById("exaArquivo")?.files?.[0] || null;

    if (!titulo || !dataRealizacao) {
        exibirErro("erroExames", "Informe o título e a data de realização do exame.");
        return;
    }

    const btn = document.getElementById("btnEnviarExame");
    if (btn) btn.disabled = true;

    try {
        const formData = new FormData();
        formData.append("titulo", titulo);
        formData.append("data_realizacao", dataRealizacao);
        if (arquivo) formData.append("file", arquivo);

        await DocumentoModel.criarExame(formData);
        event.target.reset();
        mostrarToast("Exame registrado com sucesso!");
        carregarExamesPaciente();
    } catch (erro) {
        exibirErro("erroExames", erro.message || "Erro ao enviar exame.");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function acionarOcrDocumento(docId) {
    try {
        const res = await DocumentoModel.acionarOcr(docId, {});
        mostrarToast(res.message || "Processamento OCR acionado.");
        carregarExamesPaciente();
    } catch (erro) {
        mostrarToast(erro.message || "Falha ao acionar OCR.", "erro");
    }
}

async function verOcrDocumento(docId) {
    const painel = document.getElementById("painelResultadoOcr");
    const conteudo = document.getElementById("conteudoResultadoOcr");
    if (!painel || !conteudo) return;

    try {
        const data = await DocumentoModel.listarOcr(docId);
        const lista = data.processamentos_ocr || [];
        painel.classList.remove("hidden");

        if (lista.length === 0) {
            conteudo.innerHTML = `<div class="list-item-box"><div><strong>Nenhum processamento OCR encontrado</strong><span>Clique em "Acionar OCR" primeiro.</span></div></div>`;
            return;
        }

        conteudo.innerHTML = lista.map((o) => `
            <div class="list-item-box">
                <div>
                    <strong>OCR #${escaparHtml(o.id)} · ${escaparHtml(o.motor_ocr || "Motor padrão")} (${escaparHtml(o.status || "-")})</strong>
                    <span>Confiança: ${escaparHtml(o.confianca ?? "-")} | Texto extraído: ${escaparHtml(o.texto_extraido || "Aguardando extração")}</span>
                </div>
                <button type="button" class="btn-outline-sm" onclick="abrirPdfDaRota('/impressao/ocr/${o.id}')">PDF OCR</button>
            </div>
        `).join("");
    } catch (erro) {
        mostrarToast(erro.message || "Erro ao consultar OCR.", "erro");
    }
}

async function carregarDocumentosPaciente() {
    const container = document.getElementById("listaDocumentosPage");
    if (!container) return;
    limparErro("erroDocumentos");

    const tipo = document.getElementById("filtroTipoDocumento")?.value || "";
    const qs = tipo ? `?tipo_documento=${encodeURIComponent(tipo)}` : "";

    try {
        const data = await DocumentoModel.listar(qs);
        const docs = data.documentos || [];
        container.innerHTML = "";

        if (docs.length === 0) {
            container.innerHTML = `<div class="list-item-box"><div><strong>Nenhum documento encontrado</strong><span>Envie um PDF ou imagem usando o formulário acima.</span></div></div>`;
            return;
        }

        docs.forEach((doc) => {
            const nomeArquivo = doc.nome_arquivo || `documento_${doc.id}`;
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(nomeArquivo)}</strong>
                    <span>Tipo: ${escaparHtml(doc.tipo_documento || "-")} | Formato: ${escaparHtml(doc.mime_type || "-")} | ${doc.data_emissao ? `Emissão: ${escaparHtml(formatarData(doc.data_emissao))}` : `Enviado em: ${escaparHtml(formatarDataHora(doc.data_envio || doc.criado_em))}`}</span>
                </div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                    <button type="button" class="btn-outline-sm btn-baixar-doc">Baixar Original</button>
                    <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('documentos', ${doc.id})">PDF</button>
                </div>
            `;
            div.querySelector(".btn-baixar-doc").addEventListener("click", () => {
                baixarArquivoDocumento(doc.id, nomeArquivo);
            });
            container.appendChild(div);
        });
    } catch (erro) {
        exibirErro("erroDocumentos", erro.message || "Erro ao listar documentos.");
    }
}

async function adicionarDocumento(event) {
    event.preventDefault();
    limparErro("erroDocumentos");

    const file = document.getElementById("docArquivo")?.files?.[0];
    const tipoDocumento = document.getElementById("docTipo").value;
    const dataEmissao = document.getElementById("docData").value;
    const diagnosticoId = document.getElementById("docDiagnosticoId")?.value.trim();

    if (!file) {
        exibirErro("erroDocumentos", "Selecione um arquivo PDF, PNG ou JPG para envio.");
        return;
    }

    const btn = document.getElementById("btnEnviarDocumento");
    if (btn) btn.disabled = true;

    try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("tipo_documento", tipoDocumento);
        if (dataEmissao) formData.append("data_emissao", dataEmissao);
        if (diagnosticoId) formData.append("diagnostico_id", diagnosticoId);

        await DocumentoModel.upload(formData);
        event.target.reset();
        mostrarToast("Documento enviado com sucesso!");
        carregarDocumentosPaciente();
    } catch (erro) {
        exibirErro("erroDocumentos", erro.message || "Erro ao enviar documento.");
    } finally {
        if (btn) btn.disabled = false;
    }
}
