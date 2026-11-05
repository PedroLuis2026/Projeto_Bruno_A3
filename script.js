const dadosIniciais = {
    paciente: {
        id: "usr_90812",
        nomeCompleto: "Maria da Conceição Silva",
        email: "maria.silva@email.com",
        cns: "700102938475681"
    },
    prontuario: {
        doencasCondicoes: ["E11 - Diabetes mellitus tipo 2"],
        alergias: ["Dipirona Sódica"],
        medicamentos: [
            {
                id: "med_01",
                nome: "Insulina Glargina 100UI/mL",
                prescritor: "Dr. Roberto Mendes (CRM 12345-PE)",
                validade: "15/11/2026",
                status: "Disponível na Farmácia"
            }
        ],
        exames: [
            {
                id: "exa_01",
                titulo: "Hemoglobina Glicada",
                data: "10/10/2026",
                arquivo: "hemoglobina_glicada.pdf"
            }
        ],
        documentos: [
            {
                id: "doc_01",
                tipo: "Laudo INSS",
                cid: "E11",
                dataEmissao: "20/10/2026"
            }
        ],
        profissionaisAutorizados: [
            {
                nome: "Dr. Roberto Mendes",
                registro: "CRM 12345-PE"
            }
        ]
    }
};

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
        localStorage.setItem("bancoProntuario", JSON.stringify(dados));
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

    if (labelTema) {
        labelTema.textContent = tema === "light" ? "Tema claro" : "Tema escuro";
    }
    if (badgeCadastro) {
        badgeCadastro.textContent = tema === "light" ? "Cadastro claro" : "Cadastro escuro";
    }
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

function realizarLogin(event) {
    event.preventDefault();
    const perfilElement = document.getElementById("perfilLogin");
    const perfil = perfilElement ? perfilElement.value : "paciente";
    const emailInformado = document.getElementById("emailLogin").value;

    const payloadLogin = {
        rota: "POST /api/auth/login",
        body: {
            email: emailInformado,
            senha: document.getElementById("senhaLogin").value,
            perfil: perfil,
            manterConectado: document.getElementById("manterConectado").checked
        }
    };
    console.log(JSON.stringify(payloadLogin, null, 2));

    if (perfil === "medico") {
        window.location.href = "medico.html";
    } else {
        window.location.href = "dashboard.html";
    }
}

function realizarCadastro(event) {
    event.preventDefault();
    const senha = document.getElementById("senhaCadastro").value;
    const confirmar = document.getElementById("confirmarSenha").value;

    if (senha !== confirmar) {
        alert("As senhas não coincidem.");
        return;
    }

    const db = obterBancoLocal();
    db.paciente.nomeCompleto = document.getElementById("nomeCadastro").value;
    db.paciente.email = document.getElementById("emailCadastro").value;
    salvarBancoLocal(db);

    const payloadCadastro = {
        rota: "POST /api/auth/cadastro",
        body: {
            nomeCompleto: db.paciente.nomeCompleto,
            email: db.paciente.email,
            senha: senha,
            perfil: "paciente"
        }
    };
    console.log(JSON.stringify(payloadCadastro, null, 2));
    window.location.href = "dashboard.html";
}

function renderizarDashboard() {
    const campoDoencas = document.getElementById("campoDoencas");
    if (!campoDoencas) return;

    const dados = obterBancoLocal().prontuario;

    document.getElementById("campoDoencas").textContent = dados.doencasCondicoes.join(", ") || "Não informado";
    document.getElementById("campoAlergias").textContent = dados.alergias.join(", ") || "Não informado";

    if (dados.medicamentos.length > 0) {
        const ultimoMed = dados.medicamentos[dados.medicamentos.length - 1];
        document.getElementById("tituloMedicamentos").textContent = `${dados.medicamentos.length} prescrição ativa`;
        document.getElementById("descMedicamentos").textContent = `${ultimoMed.nome} - ${ultimoMed.prescritor}`;
    }

    if (dados.exames.length > 0) {
        const ultimoExa = dados.exames[dados.exames.length - 1];
        document.getElementById("tituloExames").textContent = `${dados.exames.length} exame guardado`;
        document.getElementById("descExames").textContent = ultimoExa.titulo;
    }

    if (dados.documentos.length > 0) {
        const ultimoDoc = dados.documentos[dados.documentos.length - 1];
        document.getElementById("tituloDocumentos").textContent = `${dados.documentos.length} documento guardado`;
        document.getElementById("descDocumentos").textContent = `${ultimoDoc.tipo} (CID ${ultimoDoc.cid})`;
    }

    if (dados.profissionaisAutorizados.length > 0) {
        const prof = dados.profissionaisAutorizados[0];
        document.getElementById("statusAutorizacao").textContent = `${prof.nome} (${prof.registro})`;
    }
}

function renderizarPaginaProntuario() {
    const listaDoencas = document.getElementById("listaDoencas");
    if (!listaDoencas) return;

    const db = obterBancoLocal();
    document.getElementById("prontNome").textContent = db.paciente.nomeCompleto;
    document.getElementById("prontEmail").textContent = db.paciente.email;
    listaDoencas.textContent = db.prontuario.doencasCondicoes.join(", ");
    document.getElementById("listaAlergias").textContent = db.prontuario.alergias.join(", ");

    const containerProf = document.getElementById("listaProfissionais");
    containerProf.innerHTML = "";
    db.prontuario.profissionaisAutorizados.forEach((prof, index) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${prof.nome}</strong>
                <span>Registro: ${prof.registro}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="revogarProfissional(${index})">Revogar</button>
        `;
        containerProf.appendChild(div);
    });
}

function adicionarCondicao(event) {
    event.preventDefault();
    const novaDoenca = document.getElementById("novaDoenca").value.trim();
    const novaAlergia = document.getElementById("novaAlergia").value.trim();
    const db = obterBancoLocal();

    if (novaDoenca) db.prontuario.doencasCondicoes.push(novaDoenca);
    if (novaAlergia) db.prontuario.alergias.push(novaAlergia);

    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "PUT /api/prontuario/dados-clinicos", body: db.prontuario }, null, 2));
    document.getElementById("novaDoenca").value = "";
    document.getElementById("novaAlergia").value = "";
    renderizarPaginaProntuario();
}

function autorizarProfissional(event) {
    event.preventDefault();
    const nome = document.getElementById("nomeProfissional").value.trim();
    const registro = document.getElementById("registroProfissional").value.trim();
    const db = obterBancoLocal();

    db.prontuario.profissionaisAutorizados.push({ nome, registro });
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "POST /api/paciente/autorizar-profissional", body: { nome, registro } }, null, 2));
    event.target.reset();
    renderizarPaginaProntuario();
}

function revogarProfissional(index) {
    const db = obterBancoLocal();
    db.prontuario.profissionaisAutorizados.splice(index, 1);
    salvarBancoLocal(db);
    renderizarPaginaProntuario();
}

function renderizarPaginaMedicamentos() {
    const tbody = document.getElementById("tabelaMedicamentosPage");
    if (!tbody) return;

    const db = obterBancoLocal();
    tbody.innerHTML = "";

    db.prontuario.medicamentos.forEach((med, index) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${med.nome}</strong></td>
            <td>${med.prescritor}</td>
            <td>${med.validade}</td>
            <td><span class="badge-pill">${med.status}</span></td>
            <td>
                <button type="button" class="btn-outline-sm" onclick="dispensarNaFarmacia(${index})">
                    Simular Baixa Farmácia
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function adicionarMedicamento(event) {
    event.preventDefault();
    const db = obterBancoLocal();
    const novoMed = {
        id: "med_" + Date.now(),
        nome: document.getElementById("medNome").value,
        prescritor: document.getElementById("medMedico").value,
        validade: document.getElementById("medValidade").value,
        status: "Disponível na Farmácia"
    };

    db.prontuario.medicamentos.push(novoMed);
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "POST /api/medico/prescricao", body: novoMed }, null, 2));
    event.target.reset();
    renderizarPaginaMedicamentos();
}

function dispensarNaFarmacia(index) {
    const db = obterBancoLocal();
    db.prontuario.medicamentos[index].status = "Retirado na Farmácia";
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "PATCH /api/medicamentos/dispensar", body: db.prontuario.medicamentos[index] }, null, 2));
    renderizarPaginaMedicamentos();
}

function renderizarPaginaExames() {
    const container = document.getElementById("listaExamesPage");
    if (!container) return;

    const db = obterBancoLocal();
    container.innerHTML = "";

    db.prontuario.exames.forEach((exame) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${exame.titulo}</strong>
                <span>Data: ${exame.data} | Arquivo: ${exame.arquivo}</span>
            </div>
            <span class="badge-pill">Anexado</span>
        `;
        container.appendChild(div);
    });
}

function adicionarExame(event) {
    event.preventDefault();
    const db = obterBancoLocal();
    const inputFile = document.getElementById("exaArquivo");
    const nomeArquivo = inputFile.files.length > 0 ? inputFile.files[0].name : "resultado_digital.pdf";

    const novoExame = {
        id: "exa_" + Date.now(),
        titulo: document.getElementById("exaTitulo").value,
        data: document.getElementById("exaData").value,
        arquivo: nomeArquivo
    };

    db.prontuario.exames.push(novoExame);
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "POST /api/exames", body: novoExame }, null, 2));
    event.target.reset();
    renderizarPaginaExames();
}

function renderizarPaginaDocumentos() {
    const container = document.getElementById("listaDocumentosPage");
    if (!container) return;

    const db = obterBancoLocal();
    container.innerHTML = "";

    db.prontuario.documentos.forEach((doc) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${doc.tipo}</strong>
                <span>CID: ${doc.cid} | Emissão: ${doc.dataEmissao}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="visualizarLaudoINSS()">Abrir Laudo</button>
        `;
        container.appendChild(div);
    });
}

function adicionarDocumento(event) {
    event.preventDefault();
    const db = obterBancoLocal();
    const novoDoc = {
        id: "doc_" + Date.now(),
        tipo: document.getElementById("docTipo").value,
        cid: document.getElementById("docCid").value,
        dataEmissao: document.getElementById("docData").value
    };

    db.prontuario.documentos.push(novoDoc);
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "POST /api/medico/documento", body: novoDoc }, null, 2));
    event.target.reset();
    renderizarPaginaDocumentos();
}

function visualizarLaudoINSS() {
    const painel = document.getElementById("painelLaudoINSS");
    if (painel) {
        const db = obterBancoLocal();
        document.getElementById("laudoCidTexto").textContent = db.prontuario.doencasCondicoes.join(", ");
        const infoEl = document.getElementById("laudoPacienteInfo");
        if (infoEl) {
            infoEl.textContent = `${db.paciente.nomeCompleto} (${db.paciente.email})`;
        }
        painel.classList.toggle("hidden");
    }
}

function renderizarPaginaMedico() {
    const nomeEl = document.getElementById("medPacNome");
    if (!nomeEl) return;

    const db = obterBancoLocal();
    nomeEl.textContent = db.paciente.nomeCompleto;
    document.getElementById("medPacEmail").textContent = db.paciente.email;
    document.getElementById("medPacDoencas").textContent = db.prontuario.doencasCondicoes.join(", ");
    document.getElementById("medPacAlergias").textContent = db.prontuario.alergias.join(", ");
}

function buscarPacienteMedico(event) {
    event.preventDefault();
    const emailBuscado = document.getElementById("emailBuscaMedico").value;
    console.log(JSON.stringify({ rota: `GET /api/prontuario?email=${emailBuscado}` }, null, 2));
    renderizarPaginaMedico();
}

function salvarDiagnosticoMedico(event) {
    event.preventDefault();
    const doenca = document.getElementById("medNovaDoenca").value.trim();
    const alergia = document.getElementById("medNovaAlergia").value.trim();
    const db = obterBancoLocal();

    if (doenca) db.prontuario.doencasCondicoes.push(doenca);
    if (alergia) db.prontuario.alergias.push(alergia);

    salvarBancoLocal(db);
    console.log(JSON.stringify({
        rota: "PUT /api/medico/ficha-clinica",
        body: {
            emailPaciente: db.paciente.email,
            novaDoenca: doenca,
            novaAlergia: alergia
        }
    }, null, 2));

    event.target.reset();
    renderizarPaginaMedico();
    alert("Ficha clínica atualizada com sucesso.");
}

function prescreverReceitaMedico(event) {
    event.preventDefault();
    const db = obterBancoLocal();
    const novaReceita = {
        id: "med_" + Date.now(),
        nome: document.getElementById("medRecNome").value,
        prescritor: document.getElementById("medRecPrescritor").value,
        validade: document.getElementById("medRecValidade").value,
        status: "Disponível na Farmácia"
    };

    db.prontuario.medicamentos.push(novaReceita);
    salvarBancoLocal(db);
    console.log(JSON.stringify({
        rota: "POST /api/medico/prescricao",
        body: {
            emailPaciente: db.paciente.email,
            ...novaReceita
        }
    }, null, 2));

    document.getElementById("medRecNome").value = "";
    document.getElementById("medRecValidade").value = "";
    alert("Receita digital enviada para o prontuário do paciente.");
}

function emitirLaudoMedico(event) {
    event.preventDefault();
    const db = obterBancoLocal();
    const novoLaudo = {
        id: "doc_" + Date.now(),
        tipo: document.getElementById("medDocTipo").value,
        cid: document.getElementById("medDocCid").value,
        dataEmissao: document.getElementById("medDocData").value
    };

    db.prontuario.documentos.push(novoLaudo);
    salvarBancoLocal(db);
    console.log(JSON.stringify({
        rota: "POST /api/medico/documento",
        body: {
            emailPaciente: db.paciente.email,
            ...novoLaudo
        }
    }, null, 2));

    document.getElementById("medDocCid").value = "";
    alert("Laudo registrado na aba de Documentos do paciente.");
}

document.addEventListener("DOMContentLoaded", () => {
    aplicarTemaSalvo();
    renderizarDashboard();
    renderizarPaginaProntuario();
    renderizarPaginaMedicamentos();
    renderizarPaginaExames();
    renderizarPaginaDocumentos();
    renderizarPaginaMedico();
});