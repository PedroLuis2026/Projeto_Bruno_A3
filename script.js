const estadoInicial = {
    usuarios: [
        {
            id: 1,
            nome: "Ex: Paciente Exemplo",
            email: "paciente@exemplo.com",
            tipo_user_id: 1,
            is_medico: false,
            status: "ativa",
            criado_em: "10/11/2026 09:00",
            dados_medico: null
        },
        {
            id: 2,
            nome: "Ex: Profissional Médico Exemplo",
            email: "medico@exemplo.com",
            tipo_user_id: 2,
            is_medico: true,
            crm: "000000",
            uf_crm: "PE",
            especialidade: "Ex: Clínica Geral",
            status: "ativa",
            criado_em: "10/11/2026 09:05",
            dados_medico: {
                crm: "000000",
                uf_crm: "PE",
                especialidade: "Ex: Clínica Geral"
            }
        }
    ],
    receita_itens: [
        {
            id: 101,
            receita_id: 10,
            medicamento_id: 1,
            descricao_original: "Ex: Medicamento Exemplo A",
            dosagem: "500mg",
            via_administracao: "Via Oral",
            frequencia: "A cada 8 horas",
            duracao: "7 dias",
            quantidade: "1 caixa (21 comprimidos)",
            orientacoes: "Ex: Tomar após as refeições",
            ordem_item: 1,
            status_farmacia: "Disponível para retirada"
        }
    ],
    processamentos_ocr: [
        {
            id: 201,
            documento_id: 301,
            nome_arquivo: "exemplo_receita_digitalizada.pdf",
            versao: 1,
            motor_ocr: "Tesseract-OCR v5",
            status: "concluido",
            confianca: "98%",
            texto_extraido: "Ex: Prescrição extraída automaticamente via OCR",
            processado_em: "10/11/2026 10:15"
        }
    ],
    documentos: [
        {
            id: 301,
            usuario_id: 1,
            nome_arquivo: "comprovante_atendimento_exemplo.pdf",
            chave_armazenamento: "privado/doc_301",
            mime_type: "application/pdf",
            tamanho_bytes: 204800,
            sha256: "e3b0c44298fc1c149afbf4c8996fb924",
            status: "processado",
            enviado_em: "10/11/2026"
        }
    ],
    autorizacoes: [
        {
            id: 401,
            nome: "Ex: Profissional Exemplo",
            registro: "CRM 00000-PE",
            especialidade: "Ex: Clínica Geral"
        }
    ],
    auditoria: [
        {
            id: 501,
            usuario_id: 99,
            acao: "CRIACAO_CONTA_PELO_RH",
            entidade: "usuarios",
            entidade_id: 1,
            data_hora: "10/11/2026 09:00",
            detalhes: "RH registrou conta inicial no sistema"
        },
        {
            id: 502,
            usuario_id: 2,
            acao: "EMISSAO_RECEITA",
            entidade: "receita_itens",
            entidade_id: 101,
            data_hora: "10/11/2026 09:30",
            detalhes: "Cadastro de item prescrito e liberação para farmácia"
        }
    ],
    chamados_suporte: [
        {
            id: 601,
            email: "paciente@exemplo.com",
            categoria: "status_farmacia",
            assunto: "Ex: Consulta de horário para retirada",
            status: "Aberto"
        }
    ]
};

function obterBancoLocal() {
    const salvo = localStorage.getItem("bancoProntuarioV2");
    if (!salvo) {
        localStorage.setItem("bancoProntuarioV2", JSON.stringify(estadoInicial));
        return estadoInicial;
    }
    return JSON.parse(salvo);
}

function salvarBancoLocal(dados) {
    localStorage.setItem("bancoProntuarioV2", JSON.stringify(dados));
}

function chamarRotaAPI(metodo, rota, body = null) {
    const pacoteRota = {
        metodo: metodo,
        rota: rota,
        timestamp: new Date().toISOString(),
        payload: body
    };
    console.log(JSON.stringify(pacoteRota, null, 2));

    const banner = document.getElementById("notificacaoRota");
    if (banner) {
        banner.textContent = `Rota acionada com sucesso: ${metodo} ${rota}`;
        banner.classList.remove("hidden");
    }
    return pacoteRota;
}

function registrarEventoAuditoria(usuarioId, acao, entidade, entidadeId, detalhes) {
    const db = obterBancoLocal();
    const novoEvento = {
        id: Date.now(),
        usuario_id: usuarioId,
        acao: acao,
        entidade: entidade,
        entidade_id: entidadeId,
        data_hora: new Date().toLocaleString("pt-BR"),
        detalhes: detalhes
    };
    db.auditoria.unshift(novoEvento);
    salvarBancoLocal(db);
    chamarRotaAPI("POST", "/api/seguranca/auditoria", novoEvento);
}

function solicitarImpressao(entidade, entidadeId) {
    const payloadImpressao = {
        entidade: entidade,
        entidade_id: entidadeId,
        formato_saida: "application/pdf",
        solicitado_em: new Date().toLocaleString("pt-BR")
    };
    chamarRotaAPI("POST", "/api/impressao/gerar", payloadImpressao);
    registrarEventoAuditoria(1, "SOLICITACAO_IMPRESSAO", entidade, entidadeId, "Geração de documento via rota de impressão");
    alert(`Rota POST /api/impressao/gerar enviada para ${entidade} (ID: ${entidadeId}). Verifique o JSON no Console.`);
}

function validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function validarSenhaForte(senha) {
    return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(senha);
}

function exibirErro(elementId, mensagem) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = mensagem;
        el.classList.remove("hidden");
    }
}

function limparErro(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.textContent = "";
        el.classList.add("hidden");
    }
}

function obterBancoLocal() {
    const salvo = localStorage.getItem("bancoProntuario");
    if (!salvo) {
        localStorage.setItem("bancoProntuario", JSON.stringify(dadosIniciais));
        return dadosIniciais;
    }
    const dados = JSON.parse(salvo);
    if (!dados.paciente.email) {
        dados.paciente.email = "maria.silva@email.com";
        delete dados.paciente.cpf;
        localbStorage.setItem("bancoProntuario", JSON.stringify(dados));
    }
    return dados;
}

function salvarBancoLocal(dados) {
    localStorage.setItem("bancoProntuario", JSON.stringify(dados));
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
    const badgeCadastro = document.getElementById("badgeTemaCadastro");
    if (labelTema) labelTema.textContent = tema === "light" ? "Tema claro" : "Tema escuro";
    if (badgeCadastro) badgeCadastro.textContent = tema === "light" ? "Cadastro claro" : "Cadastro escuro";
}

function mostrarSenha(inputId, btn) {
    const input = document.getElementById(inputId);
    const span = btn.querySelector("span");
    if (input.type === "password") {
        input.type = "text";
        span.textContent = "Ocultar";
    } else {
        input.type = "password";
        span.textContent = "Mostrar";
    }
}

function definirTipoMedicoCadastro(ehMedico) {
    const inputHidden = document.getElementById("isMedicoInput");
    const camposExtras = document.getElementById("camposExtrasMedico");
    const btnSim = document.getElementById("btnSimMedico");
    const btnNao = document.getElementById("btnNaoMedico");

    if (!inputHidden) return;
    inputHidden.value = ehMedico ? "true" : "false";

    if (ehMedico) {
        camposExtras.classList.remove("hidden");
        btnSim.classList.add("active");
        btnNao.classList.remove("active");
    } else {
        camposExtras.classList.add("hidden");
        btnNao.classList.add("active");
        btnSim.classList.remove("active");
    }
}

function definirMedicoNoRH(ehMedico) {
    const inputHidden = document.getElementById("rhIsMedico");
    const campos = document.getElementById("rhCamposMedico");
    const btnSim = document.getElementById("rhBtnSimMedico");
    const btnNao = document.getElementById("rhBtnNaoMedico");

    if (!inputHidden) return;
    inputHidden.value = ehMedico ? "true" : "false";

    if (ehMedico) {
        campos.classList.remove("hidden");
        btnSim.classList.add("active");
        btnNao.classList.remove("active");
    } else {
        campos.classList.add("hidden");
        btnNao.classList.add("active");
        btnSim.classList.remove("active");
    }
}

function realizarLogin(event) {
    event.preventDefault();
    limparErro("erroLogin");

    const email = document.getElementById("emailLogin").value.trim();
    const senha = document.getElementById("senhaLogin").value;

    if (!validarEmail(email)) {
        exibirErro("erroLogin", "Informe um e-mail válido (Ex: usuario@exemplo.com).");
        return;
    }

    if (senha.length < 8) {
        exibirErro("erroLogin", "A senha deve ter no mínimo 8 caracteres.");
        return;
    }

    chamarRotaAPI("POST", "/api/auth/login", {
        email: email,
        senha_hash: "hash_gerado_no_backend",
        manter_conectado: document.getElementById("manterConectado").checked
    });

    const emailLower = email.toLowerCase();
    if (emailLower.includes("rh")) {
        window.location.href = "rh.html";
    } else if (emailLower.includes("medico") || emailLower.includes("dr")) {
        window.location.href = "medico.html";
    } else {
        window.location.href = "dashboard.html";
    }
}

function realizarCadastro(event) {
    event.preventDefault();
    limparErro("erroCadastro");

    const nome = document.getElementById("nomeCadastro").value.trim();
    const email = document.getElementById("emailCadastro").value.trim();
    const senha = document.getElementById("senhaCadastro").value;
    const confirmar = document.getElementById("confirmarSenha").value;
    const termos = document.getElementById("aceiteTermos").checked;
    const isMedico = document.getElementById("isMedicoInput").value === "true";

    if (nome.length < 6) {
        exibirErro("erroCadastro", "Informe o nome completo da pessoa (mínimo de 6 caracteres).");
        return;
    }
    if (!validarEmail(email)) {
        exibirErro("erroCadastro", "Informe um endereço de e-mail válido.");
        return;
    }
    if (!validarSenhaForte(senha)) {
        exibirErro("erroCadastro", "A senha inicial deve conter no mínimo 8 caracteres, letra maiúscula, minúscula e número.");
        return;
    }
    if (senha !== confirmar) {
        exibirErro("erroCadastro", "As senhas informadas não coincidem.");
        return;
    }
    if (!termos) {
        exibirErro("erroCadastro", "Confirme a verificação de dados pelo RH para prosseguir.");
        return;
    }

    const crm = document.getElementById("crmCadastro").value.trim();
    const ufCrm = document.getElementById("ufCrmCadastro").value.trim().toUpperCase();
    const especialidade = document.getElementById("espCadastro").value.trim();

    if (isMedico && (!crm || !ufCrm)) {
        exibirErro("erroCadastro", "Para cadastrar um médico, informe obrigatoriamente o CRM e a UF do CRM.");
        return;
    }

    const db = obterBancoLocal();
    const novoUsuario = {
        id: Date.now(),
        criado_por_rh_matricula: "Ex: RH-001",
        nome: nome,
        email: email,
        tipo_user_id: isMedico ? 2 : 1,
        is_medico: isMedico,
        crm: isMedico ? crm : null,
        uf_crm: isMedico ? ufCrm : null,
        especialidade: isMedico ? (especialidade || "Ex: Clínica Geral") : null,
        status: "ativa",
        criado_em: new Date().toLocaleString("pt-BR"),
        dados_medico: isMedico ? { crm: crm, uf_crm: ufCrm, especialidade: especialidade || "Ex: Clínica Geral" } : null
    };

    db.usuarios.push(novoUsuario);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/rh/usuarios/registro", novoUsuario);
    registrarEventoAuditoria(99, "CRIACAO_CONTA_PELO_RH", "usuarios", novoUsuario.id, `RH criou conta para ${email} (Médico: ${isMedico})`);

    event.target.reset();
    definirTipoMedicoCadastro(false);
    alert("Conta criada com sucesso pelo RH! Redirecionando para a lista de contas e auditoria.");
    window.location.href = "rh.html";
}

function renderizarDashboard() {
    const statusFarmaciaEl = document.getElementById("campoStatusFarmacia");
    if (!statusFarmaciaEl) return;

    const db = obterBancoLocal();
    const ultimoItem = db.receita_itens[db.receita_itens.length - 1];

    if (ultimoItem) {
        statusFarmaciaEl.textContent = ultimoItem.status_farmacia;
        document.getElementById("tituloMedicamentos").textContent = `${db.receita_itens.length} item(ns) prescrito(s)`;
        document.getElementById("descMedicamentos").textContent = `${ultimoItem.descricao_original} (${ultimoItem.dosagem}) - ${ultimoItem.status_farmacia}`;
    }

    if (db.processamentos_ocr.length > 0) {
        const ultimoOcr = db.processamentos_ocr[db.processamentos_ocr.length - 1];
        document.getElementById("tituloExames").textContent = `${db.processamentos_ocr.length} arquivo(s) processado(s)`;
        document.getElementById("descExames").textContent = `${ultimoOcr.nome_arquivo} (${ultimoOcr.status})`;
    }

    if (db.documentos.length > 0) {
        const ultimoDoc = db.documentos[db.documentos.length - 1];
        document.getElementById("tituloDocumentos").textContent = `${db.documentos.length} documento(s) arquivado(s)`;
        document.getElementById("descDocumentos").textContent = ultimoDoc.nome_arquivo;
    }

    if (db.autorizacoes.length > 0) {
        const aut = db.autorizacoes[0];
        document.getElementById("statusAutorizacao").textContent = `${aut.nome} (${aut.registro})`;
    } else {
        document.getElementById("statusAutorizacao").textContent = "Nenhum profissional autorizado";
    }
}

function renderizarPaginaProntuario() {
    const containerProf = document.getElementById("listaProfissionais");
    if (!containerProf) return;

    const db = obterBancoLocal();
    const paciente = db.usuarios[0];
    document.getElementById("prontId").textContent = `usr_${paciente.id}`;
    document.getElementById("prontNome").textContent = paciente.nome;
    document.getElementById("prontEmail").textContent = paciente.email;
    document.getElementById("prontStatus").textContent = paciente.status;

    containerProf.innerHTML = "";
    db.autorizacoes.forEach((prof, index) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${prof.nome}</strong>
                <span>Registro: ${prof.registro} | Atuação: ${prof.especialidade}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="revogarProfissional(${index})">Revogar via Rota</button>
        `;
        containerProf.appendChild(div);
    });
}

function autorizarProfissional(event) {
    event.preventDefault();
    limparErro("erroAutorizacao");

    const nome = document.getElementById("nomeProfissional").value.trim();
    const registro = document.getElementById("registroProfissional").value.trim().toUpperCase();
    const especialidade = document.getElementById("espProfissional").value.trim();

    if (nome.length < 4 || registro.length < 4) {
        exibirErro("erroAutorizacao", "Preencha o nome e o registro do profissional corretamente.");
        return;
    }

    const db = obterBancoLocal();
    const novaAut = {
        id: Date.now(),
        nome: nome,
        registro: registro,
        especialidade: especialidade || "Geral"
    };

    db.autorizacoes.push(novaAut);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/seguranca/autorizacoes", novaAut);
    registrarEventoAuditoria(1, "AUTORIZACAO_PROFISSIONAL", "autorizacoes", novaAut.id, `Permissão concedida para ${registro}`);

    event.target.reset();
    renderizarPaginaProntuario();
}

function revogarProfissional(index) {
    const db = obterBancoLocal();
    const removido = db.autorizacoes.splice(index, 1)[0];
    salvarBancoLocal(db);

    chamarRotaAPI("DELETE", `/api/seguranca/autorizacoes/${removido.id}`, removido);
    registrarEventoAuditoria(1, "REVOGACAO_PROFISSIONAL", "autorizacoes", removido.id, `Permissão revogada de ${removido.registro}`);
    renderizarPaginaProntuario();
}

function renderizarPaginaMedicamentos() {
    const tbody = document.getElementById("tabelaMedicamentosPage");
    if (!tbody) return;

    const db = obterBancoLocal();
    tbody.innerHTML = "";

    db.receita_itens.forEach((item) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>
                <strong>${item.descricao_original}</strong>
                <div style="font-size: 12px; color: var(--text-muted);">Dosagem: ${item.dosagem} | ${item.orientacoes}</div>
            </td>
            <td>${item.via_administracao} | ${item.frequencia} (${item.duracao})</td>
            <td>${item.quantidade}</td>
            <td><span class="badge-pill">${item.status_farmacia}</span></td>
            <td>
                <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('receita_itens', ${item.id})">
                    Imprimir Receita
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function consultarStatusFarmaciaRota() {
    const db = obterBancoLocal();
    chamarRotaAPI("GET", "/api/farmacia/prescricoes/status", { itens: db.receita_itens });
    renderizarPaginaMedicamentos();
}

function renderizarPaginaExames() {
    const container = document.getElementById("listaExamesPage");
    if (!container) return;

    const db = obterBancoLocal();
    container.innerHTML = "";

    db.processamentos_ocr.forEach((ocr) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${ocr.nome_arquivo} (Motor: ${ocr.motor_ocr})</strong>
                <span>Status OCR: ${ocr.status} | Confiança: ${ocr.confianca} | Extraído: ${ocr.texto_extraido}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('processamentos_ocr', ${ocr.id})">Imprimir via Rota</button>
        `;
        container.appendChild(div);
    });
}

function adicionarExame(event) {
    event.preventDefault();
    const titulo = document.getElementById("exaTitulo").value.trim();
    const motor = document.getElementById("exaMotor").value.trim();
    const inputFile = document.getElementById("exaArquivo");
    const nomeArquivo = inputFile.files.length > 0 ? inputFile.files[0].name : "arquivo_exemplo_ocr.pdf";

    const db = obterBancoLocal();
    const novoOcr = {
        id: Date.now(),
        documento_id: Date.now() + 1,
        nome_arquivo: nomeArquivo,
        versao: 1,
        motor_ocr: motor,
        status: "concluido",
        confianca: "96%",
        texto_extraido: titulo,
        processado_em: new Date().toLocaleString("pt-BR")
    };

    db.processamentos_ocr.push(novoOcr);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/ocr/processar", novoOcr);
    registrarEventoAuditoria(1, "PROCESSAMENTO_OCR", "processamentos_ocr", novoOcr.id, `Arquivo ${nomeArquivo} processado via OCR`);

    event.target.reset();
    renderizarPaginaExames();
}

function renderizarPaginaDocumentos() {
    const container = document.getElementById("listaDocumentosPage");
    if (!container) return;

    const db = obterBancoLocal();
    container.innerHTML = "";

    db.documentos.forEach((doc) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${doc.nome_arquivo}</strong>
                <span>Formato: ${doc.mime_type} | Status: ${doc.status} | Enviado em: ${doc.enviado_em}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('documentos', ${doc.id})">Chamar Rota de Impressão</button>
        `;
        container.appendChild(div);
    });
}

function adicionarDocumento(event) {
    event.preventDefault();
    const nomeArquivo = document.getElementById("docNomeArquivo").value.trim();
    const mimeType = document.getElementById("docMimeType").value.trim();
    const data = document.getElementById("docData").value.trim();

    const db = obterBancoLocal();
    const novoDoc = {
        id: Date.now(),
        usuario_id: 1,
        nome_arquivo: nomeArquivo,
        chave_armazenamento: "privado/doc_" + Date.now(),
        mime_type: mimeType,
        tamanho_bytes: 150200,
        sha256: "hash_sha256_exemplo",
        status: "processado",
        enviado_em: data
    };

    db.documentos.push(novoDoc);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/documentos/upload", novoDoc);
    registrarEventoAuditoria(1, "ENVIO_DOCUMENTO", "documentos", novoDoc.id, `Arquivo ${nomeArquivo} registrado`);

    event.target.reset();
    renderizarPaginaDocumentos();
}

function renderizarPaginaMedico() {
    const tbody = document.getElementById("tabelaMedicamentosMedico");
    if (!tbody) return;

    const db = obterBancoLocal();
    tbody.innerHTML = "";

    db.receita_itens.forEach((item, index) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${item.descricao_original} (${item.dosagem})</strong></td>
            <td>${item.frequencia} - ${item.duracao}</td>
            <td><span class="badge-pill">${item.status_farmacia}</span></td>
            <td>
                <select class="select-input" style="padding: 6px 10px; font-size: 12px;" onchange="alterarStatusFarmacia(${index}, this.value)">
                    <option value="Aguardando separação" ${item.status_farmacia === "Aguardando separação" ? "selected" : ""}>Aguardando separação</option>
                    <option value="Em separação na farmácia" ${item.status_farmacia === "Em separação na farmácia" ? "selected" : ""}>Em separação na farmácia</option>
                    <option value="Disponível para retirada" ${item.status_farmacia === "Disponível para retirada" ? "selected" : ""}>Disponível para retirada</option>
                    <option value="Entregue ao paciente" ${item.status_farmacia === "Entregue ao paciente" ? "selected" : ""}>Entregue ao paciente</option>
                </select>
            </td>
            <td>
                <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('receita_itens', ${item.id})">
                    Imprimir via Rota
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function buscarPacienteMedico(event) {
    event.preventDefault();
    const email = document.getElementById("emailBuscaMedico").value.trim();
    chamarRotaAPI("GET", `/api/usuarios/busca?email=${encodeURIComponent(email)}`);
    renderizarPaginaMedico();
}

function prescreverReceitaMedico(event) {
    event.preventDefault();
    const db = obterBancoLocal();

    const novoItem = {
        id: Date.now(),
        receita_id: 10,
        medicamento_id: Date.now() + 1,
        descricao_original: document.getElementById("medRecDescricao").value.trim(),
        dosagem: document.getElementById("medRecDosagem").value.trim(),
        via_administracao: document.getElementById("medRecVia").value.trim(),
        frequencia: document.getElementById("medRecFreq").value.trim(),
        duracao: document.getElementById("medRecDuracao").value.trim(),
        quantidade: document.getElementById("medRecQtd").value.trim(),
        orientacoes: document.getElementById("medRecOrientacoes").value.trim() || "Sem orientações adicionais",
        ordem_item: db.receita_itens.length + 1,
        status_farmacia: "Disponível para retirada"
    };

    db.receita_itens.push(novoItem);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/prescricoes/itens", novoItem);
    registrarEventoAuditoria(2, "CRIACAO_PRESCRICAO", "receita_itens", novoItem.id, `Prescrição de ${novoItem.descricao_original}`);

    event.target.reset();
    renderizarPaginaMedico();
}

function alterarStatusFarmacia(index, novoStatus) {
    const db = obterBancoLocal();
    const item = db.receita_itens[index];
    item.status_farmacia = novoStatus;
    salvarBancoLocal(db);

    chamarRotaAPI("PATCH", `/api/farmacia/prescricoes/${item.id}/status`, {
        receita_item_id: item.id,
        status_farmacia: novoStatus
    });
    registrarEventoAuditoria(2, "ATUALIZACAO_STATUS_FARMACIA", "receita_itens", item.id, `Status alterado para: ${novoStatus}`);
    renderizarPaginaMedico();
}

function renderizarPaginaRH() {
    const tbodyAuditoria = document.getElementById("tabelaAuditoriaRH");
    const listaUsuarios = document.getElementById("listaUsuariosRH");
    if (!tbodyAuditoria || !listaUsuarios) return;

    const db = obterBancoLocal();

    listaUsuarios.innerHTML = "";
    db.usuarios.forEach((usr) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        const crmVal = usr.crm || usr.dados_medico?.crm || "000000";
        const ufVal = usr.uf_crm || usr.dados_medico?.uf_crm || "UF";
        const infoMedico = usr.is_medico ? `Médico (CRM ${crmVal}-${ufVal})` : "Paciente / Geral";
        div.innerHTML = `
            <div>
                <strong>${usr.nome} (${usr.email})</strong>
                <span>Perfil: ${infoMedico} | Status: ${usr.status} | Criado em: ${usr.criado_em}</span>
            </div>
            <span class="badge-pill">ID: ${usr.id}</span>
        `;
        listaUsuarios.appendChild(div);
    });

    tbodyAuditoria.innerHTML = "";
    db.auditoria.forEach((ev) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>#${ev.id}</td>
            <td>usr_${ev.usuario_id}</td>
            <td><strong>${ev.acao}</strong></td>
            <td>${ev.entidade} (#${ev.entidade_id})</td>
            <td>${ev.data_hora}</td>
            <td>${ev.detalhes}</td>
        `;
        tbodyAuditoria.appendChild(tr);
    });
}

function registrarUsuarioPeloRH(event) {
    event.preventDefault();
    const nome = document.getElementById("rhNome").value.trim();
    const email = document.getElementById("rhEmail").value.trim();
    const isMedico = document.getElementById("rhIsMedico").value === "true";
    const crm = document.getElementById("rhCrm").value.trim();
    const ufCrm = document.getElementById("rhUfCrm").value.trim().toUpperCase();
    const especialidade = document.getElementById("rhEspecialidade").value.trim();

    if (!nome || !validarEmail(email)) {
        alert("Preencha o nome e um e-mail válido.");
        return;
    }

    const db = obterBancoLocal();
    const novoUsuario = {
        id: Date.now(),
        criado_por_rh_matricula: "Ex: RH-001",
        nome: nome,
        email: email,
        tipo_user_id: isMedico ? 2 : 1,
        is_medico: isMedico,
        crm: isMedico ? crm : null,
        uf_crm: isMedico ? ufCrm : null,
        especialidade: isMedico ? (especialidade || "Ex: Clínica Geral") : null,
        status: "ativa",
        criado_em: new Date().toLocaleString("pt-BR"),
        dados_medico: isMedico ? { crm: crm, uf_crm: ufCrm, especialidade: especialidade || "Ex: Clínica Geral" } : null
    };

    db.usuarios.push(novoUsuario);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/rh/usuarios/registro", novoUsuario);
    registrarEventoAuditoria(99, "CRIACAO_CONTA_PELO_RH", "usuarios", novoUsuario.id, `RH registrou conta para ${email} (Médico: ${isMedico})`);

    event.target.reset();
    definirMedicoNoRH(false);
    renderizarPaginaRH();
}

function carregarHistoricoAuditoriaRota() {
    const db = obterBancoLocal();
    chamarRotaAPI("GET", "/api/rh/auditoria", { total_eventos: db.auditoria.length });
    renderizarPaginaRH();
}

function renderizarPaginaSuporte() {
    const container = document.getElementById("listaChamadosSuporte");
    if (!container) return;

    const db = obterBancoLocal();
    container.innerHTML = "";

    db.chamados_suporte.forEach((ch) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>#${ch.id} - ${ch.assunto}</strong>
                <span>Contato: ${ch.email} | Categoria: ${ch.categoria}</span>
            </div>
            <span class="badge-pill">${ch.status}</span>
        `;
        container.appendChild(div);
    });
}

function enviarChamadoSuporte(event) {
    event.preventDefault();
    const email = document.getElementById("supEmail").value.trim();
    const categoria = document.getElementById("supCategoria").value;
    const assunto = document.getElementById("supAssunto").value.trim();
    const mensagem = document.getElementById("supMensagem").value.trim();

    if (!validarEmail(email) || !assunto || !mensagem) {
        alert("Preencha todos os campos do chamado com um e-mail válido.");
        return;
    }

    const db = obterBancoLocal();
    const novoChamado = {
        id: Date.now(),
        email: email,
        categoria: categoria,
        assunto: assunto,
        mensagem: mensagem,
        status: "Enviado ao Suporte"
    };

    db.chamados_suporte.unshift(novoChamado);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/suporte/chamados", novoChamado);
    registrarEventoAuditoria(1, "ABERTURA_CHAMADO_SUPORTE", "suporte", novoChamado.id, `Chamado: ${assunto}`);

    event.target.reset();
    renderizarPaginaSuporte();
}

document.addEventListener("DOMContentLoaded", () => {
    aplicarTemaSalvo();
    renderizarDashboard();
    renderizarPaginaProntuario();
    renderizarPaginaMedicamentos();
    renderizarPaginaExames();
    renderizarPaginaDocumentos();
    renderizarPaginaMedico();
    renderizarPaginaRH();
    renderizarPaginaSuporte();
});