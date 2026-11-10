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
                tipo: "Laudo Pericial INSS",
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

function validarEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    return regex.test(email.trim());
}

function validarSenhaForte(senha) {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    return regex.test(senha);
}

function validarNomeCompleto(nome) {
    const limpo = nome.trim();
    return limpo.length >= 8 && limpo.includes(" ");
}

function validarFormatoCID(texto) {
    const regex = /^[A-Z]\d{2}/i;
    return regex.test(texto.trim());
}

function validarRegistroConselho(registro) {
    const regex = /^(CRM|CRF)[\s-]?\d{3,8}([\/-][A-Z]{2})?$/i;
    return regex.test(registro.trim());
}

function validarDataBR(data) {
    const regex = /^\d{2}\/\d{2}\/\d{4}$/;
    return regex.test(data.trim());
}

function exibirErro(elementId, mensagem) {
    const el = document.getElementById(elementId);
    if (!el) {
        alert(mensagem);
        return;
    }
    el.textContent = mensagem;
    el.classList.remove("hidden");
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
    limparErro("erroLogin");

    const emailInformado = document.getElementById("emailLogin").value.trim();
    const senhaInformada = document.getElementById("senhaLogin").value;

    if (!validarEmail(emailInformado)) {
        exibirErro("erroLogin", "Informe um endereço de e-mail válido (ex: usuario@dominio.com).");
        return;
    }

    if (senhaInformada.length < 8) {
        exibirErro("erroLogin", "A senha deve possuir no mínimo 8 caracteres.");
        return;
    }

    const payloadLogin = {
        rota: "POST /api/auth/login",
        body: {
            email: emailInformado,
            senha: senhaInformada,
            manterConectado: document.getElementById("manterConectado").checked
        }
    };
    console.log(JSON.stringify(payloadLogin, null, 2));

    const ehMedico = emailInformado.toLowerCase().includes("medico") || emailInformado.toLowerCase().includes("dr.");
    if (ehMedico) {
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

    if (!validarNomeCompleto(nome)) {
        exibirErro("erroCadastro", "O nome completo deve ter no mínimo 8 caracteres e incluir nome e sobrenome.");
        return;
    }

    if (!validarEmail(email)) {
        exibirErro("erroCadastro", "Digite um endereço de e-mail válido.");
        return;
    }

    if (!validarSenhaForte(senha)) {
        exibirErro("erroCadastro", "A senha deve ter pelo menos 8 caracteres, uma letra maiúscula, uma minúscula e um número.");
        return;
    }

    if (senha !== confirmar) {
        exibirErro("erroCadastro", "A confirmação de senha não coincide com a senha digitada.");
        return;
    }

    if (!termos) {
        exibirErro("erroCadastro", "Você precisa aceitar os Termos de Uso e a Política de Privacidade.");
        return;
    }

    const db = obterBancoLocal();
    db.paciente.nomeCompleto = nome;
    db.paciente.email = email;
    salvarBancoLocal(db);

    const payloadCadastro = {
        rota: "POST /api/auth/cadastro",
        body: {
            nomeCompleto: nome,
            email: email,
            senha: senha,
            aceitouTermos: termos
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

function autorizarProfissional(event) {
    event.preventDefault();
    limparErro("erroAutorizacao");

    const nome = document.getElementById("nomeProfissional").value.trim();
    const registro = document.getElementById("registroProfissional").value.trim().toUpperCase();

    if (nome.length < 5) {
        exibirErro("erroAutorizacao", "Informe o nome completo do profissional (mínimo de 5 caracteres).");
        return;
    }

    if (!validarRegistroConselho(registro)) {
        exibirErro("erroAutorizacao", "Formato de registro inválido. Use o padrão CRM ou CRF seguido de números (ex: CRM 12345-PE).");
        return;
    }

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

    db.prontuario.medicamentos.forEach((med) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${med.nome}</strong></td>
            <td>${med.prescritor}</td>
            <td>${med.validade}</td>
            <td><span class="badge-pill">${med.status}</span></td>
        `;
        tbody.appendChild(tr);
    });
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
    const titulo = document.getElementById("exaTitulo").value.trim();
    const data = document.getElementById("exaData").value.trim();

    if (titulo.length < 4 || !validarDataBR(data)) {
        alert("Informe um título válido (mín. 4 caracteres) e a data no formato DD/MM/AAAA.");
        return;
    }

    const db = obterBancoLocal();
    const inputFile = document.getElementById("exaArquivo");
    const nomeArquivo = inputFile.files.length > 0 ? inputFile.files[0].name : "resultado_digital.pdf";

    const novoExame = {
        id: "exa_" + Date.now(),
        titulo: titulo,
        data: data,
        arquivo: nomeArquivo
    };

    db.prontuario.exames.push(novoExame);
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "POST /api/paciente/exames", body: novoExame }, null, 2));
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
    const tipo = document.getElementById("docTipo").value.trim();
    const cid = document.getElementById("docCid").value.trim().toUpperCase();
    const data = document.getElementById("docData").value.trim();

    if (!validarFormatoCID(cid) || !validarDataBR(data)) {
        alert("Informe um código CID-10 válido (ex: E11) e data no formato DD/MM/AAAA.");
        return;
    }

    const db = obterBancoLocal();
    const novoDoc = {
        id: "doc_" + Date.now(),
        tipo: tipo,
        cid: cid,
        dataEmissao: data
    };

    db.prontuario.documentos.push(novoDoc);
    salvarBancoLocal(db);
    console.log(JSON.stringify({ rota: "POST /api/paciente/documentos", body: novoDoc }, null, 2));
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

    const tbody = document.getElementById("tabelaMedicamentosMedico");
    if (tbody) {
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
                        Confirmar Retirada
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }
}

function buscarPacienteMedico(event) {
    event.preventDefault();
    limparErro("erroMedico");

    const emailBuscado = document.getElementById("emailBuscaMedico").value.trim();
    if (!validarEmail(emailBuscado)) {
        exibirErro("erroMedico", "Digite um e-mail de paciente válido para realizar a busca.");
        return;
    }

    console.log(JSON.stringify({ rota: `GET /api/prontuario?email=${emailBuscado}` }, null, 2));
    renderizarPaginaMedico();
}

function salvarDiagnosticoMedico(event) {
    event.preventDefault();
    limparErro("erroMedico");

    const doenca = document.getElementById("medNovaDoenca").value.trim();
    const alergia = document.getElementById("medNovaAlergia").value.trim();

    if (!doenca && !alergia) {
        exibirErro("erroMedico", "Preencha pelo menos um diagnóstico (CID-10) ou alergia para atualizar a ficha.");
        return;
    }

    if (doenca && !validarFormatoCID(doenca)) {
        exibirErro("erroMedico", "O diagnóstico precisa começar com o código CID-10 válido (ex: E11 - Diabetes ou I10 - Hipertensão).");
        return;
    }

    if (alergia && alergia.length < 3) {
        exibirErro("erroMedico", "A descrição da alergia deve ter no mínimo 3 caracteres.");
        return;
    }

    const db = obterBancoLocal();
    if (doenca) db.prontuario.doencasCondicoes.push(doenca);
    if (alergia) db.prontuario.alergias.push(alergia);

    salvarBancoLocal(db);
    console.log(JSON.stringify({
        rota: "PUT /api/medico/ficha-clinica",
        body: {
            emailPaciente: db.paciente.email,
            cidCondicao: doenca,
            alergia: alergia
        }
    }, null, 2));

    event.target.reset();
    renderizarPaginaMedico();
}

function prescreverReceitaMedico(event) {
    event.preventDefault();
    limparErro("erroMedico");

    const nomeMed = document.getElementById("medRecNome").value.trim();
    const prescritor = document.getElementById("medRecPrescritor").value.trim();
    const validade = document.getElementById("medRecValidade").value.trim();

    if (nomeMed.length < 5) {
        exibirErro("erroMedico", "Informe o nome do medicamento e a dosagem (mínimo de 5 caracteres).");
        return;
    }

    if (!validarDataBR(validade)) {
        exibirErro("erroMedico", "Informe a validade da receita no formato DD/MM/AAAA.");
        return;
    }

    const db = obterBancoLocal();
    const novaReceita = {
        id: "med_" + Date.now(),
        nome: nomeMed,
        prescritor: prescritor,
        validade: validade,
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
    renderizarPaginaMedico();
}

function dispensarNaFarmacia(index) {
    const db = obterBancoLocal();
    db.prontuario.medicamentos[index].status = "Retirado na Farmácia";
    salvarBancoLocal(db);
    console.log(JSON.stringify({
        rota: "PATCH /api/medicamentos/dispensar",
        body: db.prontuario.medicamentos[index]
    }, null, 2));
    renderizarPaginaMedico();
}

function emitirLaudoMedico(event) {
    event.preventDefault();
    limparErro("erroMedico");

    const tipo = document.getElementById("medDocTipo").value.trim();
    const cid = document.getElementById("medDocCid").value.trim().toUpperCase();
    const data = document.getElementById("medDocData").value.trim();

    if (!validarFormatoCID(cid)) {
        exibirErro("erroMedico", "Informe um código CID-10 válido (ex: E11, A54, I10).");
        return;
    }

    if (!validarDataBR(data)) {
        exibirErro("erroMedico", "Informe a data de emissão no formato DD/MM/AAAA.");
        return;
    }

    const db = obterBancoLocal();
    const novoLaudo = {
        id: "doc_" + Date.now(),
        tipo: tipo,
        cid: cid,
        dataEmissao: data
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
    renderizarPaginaMedico();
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