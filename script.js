// Configuracao da API (basta preencher BASE_URL e colocar true para ligar com o backend)
const API_CONFIG = {
    BASE_URL: "",
    USAR_API_REAL: false
};

const ADMIN_USUARIO = "A3BRUNO";
const ADMIN_SENHA = "20262026";

const estadoInicial = {
    usuarios: [
        {
            id: 1,
            nome: "Alexandre Lucas",
            email: "paciente@exemplo.com",
            tipo_user_id: 1,
            perfil: "paciente",
            is_medico: false,
            is_rh: false,
            cns: "700102938475681",
            doencas: "Hipertensão controlada (I10)",
            alergias: "Dipirona",
            status: "ativa",
            criado_em: "10/11/2026 09:00",
            dados_medico: null,
            dados_rh: null
        },
        {
            id: 2,
            nome: "Dr. Alexandre Lucas",
            email: "medico@exemplo.com",
            tipo_user_id: 2,
            perfil: "medico",
            is_medico: true,
            is_rh: false,
            crm: "123456",
            uf_crm: "PE",
            especialidade: "Clínica Geral",
            status: "ativa",
            criado_em: "10/11/2026 09:05",
            dados_medico: {
                crm: "123456",
                uf_crm: "PE",
                especialidade: "Clínica Geral"
            },
            dados_rh: null
        },
        {
            id: 3,
            nome: "Alexandre Lucas",
            email: "rh@exemplo.com",
            tipo_user_id: 3,
            perfil: "rh",
            is_medico: false,
            is_rh: true,
            matricula_rh: "RH-001",
            setor: "Gestão de Pessoas",
            status: "ativa",
            criado_em: "10/11/2026 09:10",
            dados_medico: null,
            dados_rh: {
                matricula: "RH-001",
                setor: "Gestão de Pessoas"
            }
        }
    ],
    receita_itens: [
        {
            id: 101,
            receita_id: 10,
            medicamento_id: 1,
            descricao_original: "Amoxicilina",
            dosagem: "500mg",
            via_administracao: "Via Oral",
            frequencia: "A cada 8 horas",
            duracao: "7 dias",
            quantidade: "1 caixa (21 comprimidos)",
            orientacoes: "Tomar após as refeições",
            ordem_item: 1,
            status_farmacia: "Disponível para retirada"
        }
    ],
    processamentos_ocr: [
        {
            id: 201,
            documento_id: 301,
            nome_arquivo: "receita_digitalizada.pdf",
            versao: 1,
            motor_ocr: "Tesseract-OCR v5",
            status: "concluido",
            confianca: "98%",
            texto_extraido: "Prescrição extraída automaticamente via OCR",
            processado_em: "10/11/2026 10:15"
        }
    ],
    documentos: [
        {
            id: 301,
            usuario_id: 1,
            nome_arquivo: "atestado_medico_consulta.pdf",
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
            nome: "Dr. Alexandre Lucas",
            registro: "CRM 123456-PE",
            especialidade: "Clínica Geral"
        }
    ],
    auditoria: [
        {
            id: 501,
            usuario_id: 3,
            acao: "CRIACAO_CONTA",
            entidade: "usuarios",
            entidade_id: 1,
            data_hora: "10/11/2026 09:00",
            detalhes: "Conta de paciente criada no sistema"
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
            nome: "Alexandre Lucas",
            email: "paciente@exemplo.com",
            categoria: "status_farmacia",
            assunto: "Consulta de horário para retirada",
            status: "Aberto"
        }
    ]
};

let toastTimer = null;

function escaparHtml(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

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
    toastTimer = setTimeout(() => el.classList.remove("visivel"), 3600);
}

function obterBancoLocal() {
    const salvo = localStorage.getItem("bancoProntuarioV4");
    if (!salvo) {
        localStorage.setItem("bancoProntuarioV4", JSON.stringify(estadoInicial));
        return JSON.parse(JSON.stringify(estadoInicial));
    }
    return JSON.parse(salvo);
}

function salvarBancoLocal(dados) {
    localStorage.setItem("bancoProntuarioV4", JSON.stringify(dados));
}

function obterUsuarioLogado() {
    try {
        const salvo = sessionStorage.getItem("usuarioLogadoA3");
        return salvo ? JSON.parse(salvo) : null;
    } catch {
        return null;
    }
}

function salvarUsuarioLogado(usuario) {
    if (usuario) sessionStorage.setItem("usuarioLogadoA3", JSON.stringify(usuario));
    else sessionStorage.removeItem("usuarioLogadoA3");
}

function obterPacienteAtivo(db) {
    const logado = obterUsuarioLogado();
    if (logado && (logado.perfil === "paciente" || logado.tipo_user_id === 1)) {
        return logado;
    }
    return db.usuarios.find((u) => u.perfil === "paciente" || u.tipo_user_id === 1) || db.usuarios[0];
}

function atualizarCabecalhoUsuario() {
    const userMenu = document.querySelector(".user-menu");
    if (!userMenu) return;

    const paginaAtual = (window.location.pathname.split("/").pop() || "").toLowerCase();
    if (paginaAtual === "admin.html") return;

    const usuario = obterUsuarioLogado();
    if (!usuario || usuario.perfil === "admin") return;

    const avatar = userMenu.querySelector(".avatar-circle");
    const nomeSpan = userMenu.querySelector("span");
    if (avatar && usuario.nome) {
        avatar.textContent = usuario.nome.trim().charAt(0).toUpperCase();
    }
    if (nomeSpan && usuario.nome) {
        nomeSpan.textContent = usuario.nome;
    }
}

function chamarRotaAPI(metodo, rota, body = null) {
    const pacoteRota = {
        metodo: metodo,
        rota: rota,
        timestamp: new Date().toISOString(),
        payload: body
    };
    console.log(JSON.stringify(pacoteRota, null, 2));

    if (API_CONFIG.USAR_API_REAL && API_CONFIG.BASE_URL) {
        const url = `${API_CONFIG.BASE_URL.replace(/\/+$/, "")}${rota}`;
        const headers = { Accept: "application/json" };
        const token = sessionStorage.getItem("tokenA3");
        if (token) headers.Authorization = `Bearer ${token}`;
        if (body !== null && metodo !== "GET") headers["Content-Type"] = "application/json";

        fetch(url, {
            method: metodo,
            headers,
            body: body !== null && metodo !== "GET" ? JSON.stringify(body) : undefined
        })
            .then((res) => res.ok ? res.json().catch(() => null) : Promise.reject(new Error(`HTTP ${res.status}`)))
            .then((data) => {
                if (data?.access_token || data?.token) {
                    sessionStorage.setItem("tokenA3", data.access_token || data.token);
                }
            })
            .catch((erro) => console.warn(`[API fallback local] ${metodo} ${rota}:`, erro.message));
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

function obterPerfilLabel(usr) {
    if (usr.perfil === "medico" || usr.is_medico || usr.tipo_user_id === 2) {
        const crmVal = usr.crm || usr.dados_medico?.crm || "000000";
        const ufVal = usr.uf_crm || usr.dados_medico?.uf_crm || "PE";
        return `Médico (CRM ${crmVal}-${ufVal})`;
    }
    if (usr.perfil === "rh" || usr.is_rh || usr.tipo_user_id === 3) {
        const setor = usr.setor || usr.dados_rh?.setor || "Gestão de Pessoas";
        return `RH (${setor})`;
    }
    return "Paciente";
}

function solicitarImpressao(entidade, entidadeId) {
    const db = obterBancoLocal();
    const paciente = obterPacienteAtivo(db);
    const dataAtual = new Date().toLocaleDateString("pt-BR");

    const payloadImpressao = {
        entidade: entidade,
        entidade_id: entidadeId,
        formato_saida: "application/pdf",
        solicitado_em: new Date().toLocaleString("pt-BR")
    };
    chamarRotaAPI("POST", "/api/impressao/gerar", payloadImpressao);
    registrarEventoAuditoria(paciente?.id || 1, "SOLICITACAO_IMPRESSAO", entidade, entidadeId, "Emissão/impressão de documento");

    let tituloDoc = "Documento Médico";
    let corpoHtml = "";

    if (entidade === "atestado_medico") {
        tituloDoc = "Atestado Médico";
        corpoHtml = `
            <p>Atesto, para os devidos fins, que <strong>${escaparHtml(paciente?.nome || "Paciente")}</strong> (${escaparHtml(paciente?.email || "")}) esteve sob atendimento médico nesta data, necessitando de afastamento de suas atividades pelo período indicado pelo profissional assistente.</p>
            <p style="margin-top: 24px;"><strong>Data de emissão:</strong> ${dataAtual}</p>
            <div style="margin-top: 48px; border-top: 1px solid #333; width: 280px; padding-top: 8px;">
                <strong>Dr. Alexandre Lucas</strong><br>CRM 123456-PE · Clínica Geral
            </div>
        `;
    } else if (entidade === "receita_itens") {
        const item = db.receita_itens.find((x) => x.id === entidadeId) || db.receita_itens[0];
        tituloDoc = "Receita Médica";
        corpoHtml = item ? `
            <p><strong>Paciente:</strong> ${escaparHtml(paciente?.nome || "Paciente")}</p>
            <hr style="margin: 16px 0;">
            <p><strong>Medicamento:</strong> ${escaparHtml(item.descricao_original)} (${escaparHtml(item.dosagem)})</p>
            <p><strong>Via / Frequência:</strong> ${escaparHtml(item.via_administracao)} · ${escaparHtml(item.frequencia)} por ${escaparHtml(item.duracao)}</p>
            <p><strong>Quantidade:</strong> ${escaparHtml(item.quantidade)}</p>
            <p><strong>Orientações:</strong> ${escaparHtml(item.orientacoes)}</p>
            <p style="margin-top: 24px;"><strong>Data:</strong> ${dataAtual}</p>
        ` : "<p>Prescrição médica emitida pela Veris Saúde.</p>";
    } else {
        tituloDoc = "Comprovante de Documento";
        corpoHtml = `<p>Documento #${escaparHtml(entidadeId)} vinculado à conta de <strong>${escaparHtml(paciente?.nome || "Paciente")}</strong>, emitido em ${dataAtual}.</p>`;
    }

    const janela = window.open("", "_blank", "width=760,height=640");
    if (janela) {
        janela.document.write(`
            <!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${tituloDoc} - Veris Saúde</title>
            <style>body{font-family:Segoe UI,Arial,sans-serif;padding:40px;color:#111;line-height:1.6}h1{color:#065f46;border-bottom:2px solid #10b981;padding-bottom:10px}.tag{font-size:12px;color:#555;text-transform:uppercase;letter-spacing:.08em}</style>
            </head><body><div class="tag">Veris Saúde · Documento Oficial</div><h1>${tituloDoc}</h1>${corpoHtml}
            <script>window.onload=function(){window.print();}</script></body></html>
        `);
        janela.document.close();
        mostrarToast(`${tituloDoc} preparado para impressão.`);
    } else {
        mostrarToast(`${tituloDoc} gerado! Libere pop-ups para abrir a prévia de impressão.`, "info");
    }
}

function alternarPainelAtestado() {
    const painel = document.getElementById("painelAtestado");
    if (!painel) return;
    painel.classList.toggle("hidden");
    const db = obterBancoLocal();
    const paciente = obterPacienteAtivo(db);
    const infoPaciente = document.getElementById("atestadoPacienteInfo");
    if (infoPaciente && paciente) {
        infoPaciente.textContent = `${paciente.nome} (${paciente.email})`;
    }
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

function selecionarTipoLogin(modo) {
    const formPadrao = document.getElementById("loginForm");
    const formAdmin = document.getElementById("adminLoginForm");
    const tabPadrao = document.getElementById("tabLoginPadrao");
    const tabAdmin = document.getElementById("tabLoginAdmin");
    const titulo = document.getElementById("tituloLoginCard");
    const subtitulo = document.getElementById("subtituloLoginCard");

    if (!formPadrao || !formAdmin) return;
    limparErro("erroLogin");

    const ehAdmin = modo === "admin";
    formPadrao.classList.toggle("hidden", ehAdmin);
    formAdmin.classList.toggle("hidden", !ehAdmin);
    tabPadrao?.classList.toggle("active", !ehAdmin);
    tabAdmin?.classList.toggle("active", ehAdmin);
    tabPadrao?.setAttribute("aria-selected", String(!ehAdmin));
    tabAdmin?.setAttribute("aria-selected", String(ehAdmin));

    if (titulo) {
        titulo.textContent = ehAdmin ? "Acesso de Administrador" : "Acesse sua conta com segurança";
    }
    if (subtitulo) {
        subtitulo.textContent = ehAdmin
            ? "Entre com as credenciais de administrador para visualizar todas as áreas (Paciente, Médico e RH)."
            : "Informe seu e-mail e senha para entrar na sua área (Paciente, Médico ou RH).";
    }
}

function realizarLoginAdmin(event) {
    event.preventDefault();
    limparErro("erroLogin");

    const usuario = document.getElementById("usuarioAdmin").value.trim();
    const senha = document.getElementById("senhaAdmin").value.trim();

    if (usuario !== ADMIN_USUARIO || senha !== ADMIN_SENHA) {
        exibirErro("erroLogin", "Usuário ou senha de administrador incorretos.");
        return;
    }

    sessionStorage.setItem("modoAdminA3", "true");
    salvarUsuarioLogado({ id: 0, nome: "Admin · A3BRUNO", email: "admin@verissaude.com", perfil: "admin" });
    chamarRotaAPI("POST", "/api/auth/admin/login", {
        usuario: usuario,
        perfil: "ADMIN",
        autenticado_em: new Date().toLocaleString("pt-BR")
    });
    registrarEventoAuditoria(0, "LOGIN_ADMIN", "sistema", 0, `Acesso administrativo realizado por ${usuario}`);
    window.location.href = "admin.html";
}

function sairDoAdmin() {
    sessionStorage.removeItem("modoAdminA3");
    salvarUsuarioLogado(null);
    window.location.href = "index.html";
}

function renderizarBarraAdmin() {
    const paginaAtual = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();

    if (paginaAtual === "index.html" || paginaAtual === "") {
        sessionStorage.removeItem("modoAdminA3");
        return;
    }

    if (sessionStorage.getItem("modoAdminA3") !== "true") return;
    if (document.getElementById("barraAdminFlutuante")) return;

    const links = [
        { href: "admin.html", label: "Painel Admin" },
        { href: "dashboard.html", label: "Aba Paciente" },
        { href: "medico.html", label: "Aba Médico" },
        { href: "rh.html", label: "Aba RH" },
        { href: "cadastro.html", label: "Cadastro" }
    ];

    const barra = document.createElement("nav");
    barra.id = "barraAdminFlutuante";
    barra.className = "admin-switcher-bar";
    barra.setAttribute("aria-label", "Navegação rápida do Administrador");

    const itensHtml = links.map((item) => {
        const ativo = paginaAtual === item.href ? " active" : "";
        return `<a href="${item.href}" class="admin-bar-link${ativo}">${item.label}</a>`;
    }).join("");

    barra.innerHTML = `
        <span class="admin-bar-badge">ADMIN · A3BRUNO</span>
        <div class="admin-bar-links">${itensHtml}</div>
        <button type="button" class="admin-bar-exit" onclick="sairDoAdmin()">Sair</button>
    `;

    document.body.classList.add("has-admin-bar");
    document.body.appendChild(barra);
}

function renderizarPaginaAdmin() {
    const elUsuarios = document.getElementById("adminTotalUsuarios");
    if (!elUsuarios) return;

    const db = obterBancoLocal();
    elUsuarios.textContent = db.usuarios.length;
    document.getElementById("adminTotalReceitas").textContent = db.receita_itens.length;
    document.getElementById("adminTotalExames").textContent = db.processamentos_ocr.length;
    document.getElementById("adminTotalDocumentos").textContent = db.documentos.length;

    const containerEventos = document.getElementById("adminUltimosEventos");
    if (containerEventos) {
        containerEventos.innerHTML = "";
        db.auditoria.slice(0, 6).forEach((ev) => {
            const div = document.createElement("div");
            div.className = "list-item-box";
            div.innerHTML = `
                <div>
                    <strong>${escaparHtml(ev.acao)}</strong>
                    <span>${escaparHtml(ev.detalhes)} | Entidade: ${escaparHtml(ev.entidade)} (#${escaparHtml(ev.entidade_id)})</span>
                </div>
                <span class="badge-pill">${escaparHtml(ev.data_hora)}</span>
            `;
            containerEventos.appendChild(div);
        });
    }
}

function selecionarPerfilCadastro(perfil) {
    const input = document.getElementById("tipoUsuarioCadastro");
    if (!input) return;
    input.value = perfil;

    const botoes = {
        paciente: document.getElementById("btnPerfilPaciente"),
        medico: document.getElementById("btnPerfilMedico"),
        rh: document.getElementById("btnPerfilRH")
    };
    Object.entries(botoes).forEach(([chave, btn]) => {
        if (!btn) return;
        const ativo = chave === perfil;
        btn.classList.toggle("active", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
    });

    document.getElementById("camposExtrasMedico")?.classList.toggle("hidden", perfil !== "medico");
    document.getElementById("camposExtrasRH")?.classList.toggle("hidden", perfil !== "rh");
}

function selecionarPerfilRH(perfil) {
    const input = document.getElementById("rhTipoUsuario");
    if (!input) return;
    input.value = perfil;

    const botoes = {
        paciente: document.getElementById("rhBtnPaciente"),
        medico: document.getElementById("rhBtnMedico"),
        rh: document.getElementById("rhBtnRH")
    };
    Object.entries(botoes).forEach(([chave, btn]) => {
        if (!btn) return;
        const ativo = chave === perfil;
        btn.classList.toggle("active", ativo);
        btn.setAttribute("aria-pressed", String(ativo));
    });

    document.getElementById("rhCamposMedico")?.classList.toggle("hidden", perfil !== "medico");
    document.getElementById("rhCamposRH")?.classList.toggle("hidden", perfil !== "rh");
}

function definirTipoMedicoCadastro(ehMedico) {
    selecionarPerfilCadastro(ehMedico ? "medico" : "paciente");
}

function definirMedicoNoRH(ehMedico) {
    selecionarPerfilRH(ehMedico ? "medico" : "paciente");
}

function realizarLogin(event) {
    event.preventDefault();
    limparErro("erroLogin");

    const email = document.getElementById("emailLogin").value.trim();
    const senha = document.getElementById("senhaLogin").value;

    if (!validarEmail(email)) {
        exibirErro("erroLogin", "Informe um e-mail válido. Para entrar como administrador, selecione a aba Login como Admin.");
        return;
    }

    if (senha.length < 8) {
        exibirErro("erroLogin", "A senha deve ter no mínimo 8 caracteres.");
        return;
    }

    sessionStorage.removeItem("modoAdminA3");
    chamarRotaAPI("POST", "/api/auth/login", {
        email: email,
        password: senha,
        manter_conectado: document.getElementById("manterConectado").checked
    });

    const db = obterBancoLocal();
    const emailLower = email.toLowerCase();
    const encontrado = db.usuarios.find((u) => String(u.email || "").toLowerCase() === emailLower);

    if (encontrado) {
        salvarUsuarioLogado(encontrado);
        if (encontrado.perfil === "rh" || encontrado.is_rh || encontrado.tipo_user_id === 3) {
            window.location.href = "rh.html";
        } else if (encontrado.perfil === "medico" || encontrado.is_medico || encontrado.tipo_user_id === 2) {
            window.location.href = "medico.html";
        } else {
            window.location.href = "dashboard.html";
        }
        return;
    }

    if (emailLower.includes("rh")) {
        salvarUsuarioLogado({ id: 3, nome: "Equipe de RH", email, perfil: "rh" });
        window.location.href = "rh.html";
    } else if (emailLower.includes("medico") || emailLower.includes("dr")) {
        salvarUsuarioLogado({ id: 2, nome: "Profissional Médico", email, perfil: "medico" });
        window.location.href = "medico.html";
    } else {
        salvarUsuarioLogado({ id: 1, nome: email.split("@")[0], email, perfil: "paciente" });
        window.location.href = "dashboard.html";
    }
}

function solicitarCodigoRecuperacao(event) {
    event.preventDefault();
    limparErro("erroRecuperacao");

    const email = document.getElementById("emailRecuperacao").value.trim();
    if (!validarEmail(email)) {
        exibirErro("erroRecuperacao", "Informe um endereço de e-mail válido para recuperar a senha.");
        return;
    }

    chamarRotaAPI("POST", "/api/auth/recuperar-senha", {
        email: email,
        solicitado_em: new Date().toLocaleString("pt-BR")
    });
    registrarEventoAuditoria(1, "SOLICITACAO_RECUPERACAO_SENHA", "usuarios", 1, `Código enviado para ${email}`);

    sessionStorage.setItem("emailRecuperacaoSenha", email);
    window.location.href = `redefinir-senha.html?email=${encodeURIComponent(email)}`;
}

function inicializarPaginaRedefinirSenha() {
    const campoEmail = document.getElementById("emailRedefinicao");
    if (!campoEmail) return;

    const params = new URLSearchParams(window.location.search);
    const emailSalvo = params.get("email") || sessionStorage.getItem("emailRecuperacaoSenha") || "";

    if (emailSalvo) {
        campoEmail.value = emailSalvo;
        const subtitulo = document.getElementById("subtituloRedefinicao");
        if (subtitulo) {
            subtitulo.textContent = `Digite o código enviado para ${emailSalvo} e defina sua nova senha.`;
        }
    }
}

function redefinirSenha(event) {
    event.preventDefault();
    limparErro("erroRedefinicao");

    const emailEl = document.getElementById("emailRedefinicao") || document.getElementById("emailRecuperacao");
    const email = emailEl ? emailEl.value.trim() : "";
    const codigo = document.getElementById("codigoVerificacao").value.trim();
    const novaSenha = document.getElementById("novaSenhaRec").value;
    const confirmar = document.getElementById("confirmarNovaSenhaRec").value;

    if (!validarEmail(email)) {
        exibirErro("erroRedefinicao", "Informe um endereço de e-mail válido.");
        return;
    }

    if (codigo.length < 4) {
        exibirErro("erroRedefinicao", "Informe o código de verificação enviado para o seu e-mail.");
        return;
    }

    if (!validarSenhaForte(novaSenha)) {
        exibirErro("erroRedefinicao", "A nova senha deve ter no mínimo 8 caracteres, letra maiúscula, minúscula e número.");
        return;
    }

    if (novaSenha !== confirmar) {
        exibirErro("erroRedefinicao", "A confirmação de senha não coincide com a nova senha.");
        return;
    }

    chamarRotaAPI("POST", "/api/auth/redefinir-senha", {
        email: email,
        codigo_verificacao: codigo,
        nova_senha: novaSenha
    });
    registrarEventoAuditoria(1, "REDEFINICAO_SENHA", "usuarios", 1, `Senha redefinida para ${email}`);

    sessionStorage.removeItem("emailRecuperacaoSenha");
    mostrarToast("Senha redefinida com sucesso! Redirecionando para o login...");
    setTimeout(() => { window.location.href = "index.html"; }, 1200);
}

function montarObjetoUsuario({ nome, email, perfil, crm, ufCrm, especialidade, matricula, setor }) {
    const mapaTipo = { paciente: 1, medico: 2, rh: 3 };
    const isMedico = perfil === "medico";
    const isRh = perfil === "rh";

    return {
        id: Date.now(),
        nome: nome,
        email: email,
        tipo_user_id: mapaTipo[perfil] || 1,
        perfil: perfil,
        is_medico: isMedico,
        is_rh: isRh,
        crm: isMedico ? crm : null,
        uf_crm: isMedico ? ufCrm : null,
        especialidade: isMedico ? (especialidade || "Clínica Geral") : null,
        matricula_rh: isRh ? (matricula || `RH-${String(Date.now()).slice(-3)}`) : null,
        setor: isRh ? (setor || "Gestão de Pessoas") : null,
        status: "ativa",
        criado_em: new Date().toLocaleString("pt-BR"),
        dados_medico: isMedico ? { crm, uf_crm: ufCrm, especialidade: especialidade || "Clínica Geral" } : null,
        dados_rh: isRh ? { matricula: matricula || null, setor: setor || "Gestão de Pessoas" } : null
    };
}

function realizarCadastro(event) {
    event.preventDefault();
    limparErro("erroCadastro");

    const nome = document.getElementById("nomeCadastro").value.trim();
    const email = document.getElementById("emailCadastro").value.trim();
    const senha = document.getElementById("senhaCadastro").value;
    const confirmar = document.getElementById("confirmarSenha").value;
    const termos = document.getElementById("aceiteTermos").checked;
    const perfil = document.getElementById("tipoUsuarioCadastro")?.value || "paciente";

    if (nome.length < 4) {
        exibirErro("erroCadastro", "Informe o nome completo (mínimo de 4 caracteres).");
        return;
    }
    if (!validarEmail(email)) {
        exibirErro("erroCadastro", "Informe um endereço de e-mail válido.");
        return;
    }
    if (!validarSenhaForte(senha)) {
        exibirErro("erroCadastro", "A senha deve conter no mínimo 8 caracteres, letra maiúscula, minúscula e número.");
        return;
    }
    if (senha !== confirmar) {
        exibirErro("erroCadastro", "As senhas informadas não coincidem.");
        return;
    }
    if (!termos) {
        exibirErro("erroCadastro", "Aceite os Termos de Uso para concluir o cadastro.");
        return;
    }

    const crm = document.getElementById("crmCadastro")?.value.trim() || "";
    const ufCrm = document.getElementById("ufCrmCadastro")?.value.trim().toUpperCase() || "";
    const especialidade = document.getElementById("espCadastro")?.value.trim() || "";
    const matricula = document.getElementById("matriculaRhCadastro")?.value.trim() || "";
    const setor = document.getElementById("setorRhCadastro")?.value.trim() || "";

    if (perfil === "medico" && (!crm || !ufCrm)) {
        exibirErro("erroCadastro", "Para cadastrar um médico, informe obrigatoriamente o CRM e a UF.");
        return;
    }

    const db = obterBancoLocal();
    if (db.usuarios.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        exibirErro("erroCadastro", "Já existe uma conta cadastrada com este e-mail.");
        return;
    }

    const novoUsuario = montarObjetoUsuario({ nome, email, perfil, crm, ufCrm, especialidade, matricula, setor });
    db.usuarios.push(novoUsuario);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/usuarios/registro", { ...novoUsuario, password: senha });
    registrarEventoAuditoria(novoUsuario.id, "CRIACAO_CONTA", "usuarios", novoUsuario.id, `Conta criada para ${email} (Perfil: ${perfil.toUpperCase()})`);

    salvarUsuarioLogado(novoUsuario);
    event.target.reset();
    selecionarPerfilCadastro("paciente");
    mostrarToast("Conta criada com sucesso! Entrando no sistema...");

    const destino = perfil === "rh" ? "rh.html" : perfil === "medico" ? "medico.html" : "dashboard.html";
    setTimeout(() => { window.location.href = destino; }, 1100);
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
    const paciente = obterPacienteAtivo(db);
    const setText = (id, valor) => {
        const el = document.getElementById(id);
        if (el) el.textContent = valor;
    };

    if (paciente) {
        setText("prontId", `usr_${paciente.id}`);
        setText("prontNome", paciente.nome);
        setText("prontEmail", paciente.email);
        setText("prontStatus", paciente.status || "Ativa");
        setText("prontCns", paciente.cns || "700102938475681");
        setText("listaDoencas", paciente.doencas || "Nenhuma condição crônica registrada");
        setText("listaAlergias", paciente.alergias || "Sem alergias registradas");
    }

    containerProf.innerHTML = "";
    db.autorizacoes.forEach((prof, index) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(prof.nome)}</strong>
                <span>Registro: ${escaparHtml(prof.registro)} | Atuação: ${escaparHtml(prof.especialidade)}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="revogarProfissional(${index})">Revogar acesso</button>
        `;
        containerProf.appendChild(div);
    });
}

function autorizarProfissional(event) {
    event.preventDefault();
    limparErro("erroAutorizacao");

    const nome = document.getElementById("nomeProfissional")?.value.trim() || "";
    const registro = document.getElementById("registroProfissional")?.value.trim().toUpperCase() || "";
    const especialidade = document.getElementById("espProfissional")?.value.trim() || "";

    if (nome.length < 4 || registro.length < 4) {
        exibirErro("erroAutorizacao", "Preencha o nome e o registro do profissional corretamente.");
        return;
    }

    const db = obterBancoLocal();
    const novaAut = {
        id: Date.now(),
        nome: nome,
        registro: registro,
        especialidade: especialidade || "Clínica Geral"
    };

    db.autorizacoes.push(novaAut);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/seguranca/autorizacoes", novaAut);
    registrarEventoAuditoria(1, "AUTORIZACAO_PROFISSIONAL", "autorizacoes", novaAut.id, `Permissão concedida para ${registro}`);

    event.target.reset();
    renderizarPaginaProntuario();
    mostrarToast("Profissional autorizado com sucesso.");
}

function revogarProfissional(index) {
    const db = obterBancoLocal();
    const removido = db.autorizacoes.splice(index, 1)[0];
    salvarBancoLocal(db);

    chamarRotaAPI("DELETE", `/api/seguranca/autorizacoes/${removido.id}`, removido);
    registrarEventoAuditoria(1, "REVOGACAO_PROFISSIONAL", "autorizacoes", removido.id, `Permissão revogada de ${removido.registro}`);
    renderizarPaginaProntuario();
    mostrarToast("Acesso revogado.");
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
                <strong>${escaparHtml(item.descricao_original)}</strong>
                <div style="font-size: 12px; color: var(--text-muted);">Dosagem: ${escaparHtml(item.dosagem)} | ${escaparHtml(item.orientacoes)}</div>
            </td>
            <td>${escaparHtml(item.via_administracao)} | ${escaparHtml(item.frequencia)} (${escaparHtml(item.duracao)})</td>
            <td>${escaparHtml(item.quantidade)}</td>
            <td><span class="badge-pill">${escaparHtml(item.status_farmacia)}</span></td>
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
    mostrarToast("Status da farmácia atualizado.");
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
                <strong>${escaparHtml(ocr.nome_arquivo)} (${escaparHtml(ocr.motor_ocr)})</strong>
                <span>Status OCR: ${escaparHtml(ocr.status)} | Confiança: ${escaparHtml(ocr.confianca)} | Data: ${escaparHtml(ocr.processado_em)} | Exame: ${escaparHtml(ocr.texto_extraido)}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('processamentos_ocr', ${ocr.id})">Imprimir</button>
        `;
        container.appendChild(div);
    });
}

function adicionarExame(event) {
    event.preventDefault();
    const titulo = document.getElementById("exaTitulo")?.value.trim() || "";
    const motor = document.getElementById("exaMotor")?.value.trim() || "Tesseract-OCR v5";
    const dataInformada = document.getElementById("exaData")?.value.trim() || new Date().toLocaleDateString("pt-BR");
    const inputFile = document.getElementById("exaArquivo");
    const nomeArquivo = inputFile?.files?.length > 0 ? inputFile.files[0].name : "exame_digitalizado.pdf";

    if (!titulo) {
        mostrarToast("Informe o nome do exame.", "erro");
        return;
    }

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
        processado_em: dataInformada
    };

    db.processamentos_ocr.push(novoOcr);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/ocr/processar", novoOcr);
    registrarEventoAuditoria(1, "PROCESSAMENTO_OCR", "processamentos_ocr", novoOcr.id, `Arquivo ${nomeArquivo} processado via OCR`);

    event.target.reset();
    renderizarPaginaExames();
    mostrarToast("Exame enviado e processado via OCR.");
}

function renderizarPaginaDocumentos() {
    const container = document.getElementById("listaDocumentosPage");
    if (!container) return;

    const db = obterBancoLocal();
    const paciente = obterPacienteAtivo(db);
    const infoPaciente = document.getElementById("atestadoPacienteInfo");
    if (infoPaciente && paciente) {
        infoPaciente.textContent = `${paciente.nome} (${paciente.email})`;
    }

    container.innerHTML = "";
    db.documentos.forEach((doc) => {
        const div = document.createElement("div");
        div.className = "list-item-box";
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(doc.nome_arquivo)}</strong>
                <span>Formato: ${escaparHtml(doc.mime_type)} | Status: ${escaparHtml(doc.status)} | Enviado em: ${escaparHtml(doc.enviado_em)}</span>
            </div>
            <button type="button" class="btn-outline-sm" onclick="solicitarImpressao('documentos', ${doc.id})">Imprimir</button>
        `;
        container.appendChild(div);
    });
}

function adicionarDocumento(event) {
    event.preventDefault();
    const nomeArquivo = document.getElementById("docNomeArquivo").value.trim();
    const mimeType = document.getElementById("docMimeType").value.trim();
    const data = document.getElementById("docData").value.trim();

    if (!nomeArquivo || !data) {
        mostrarToast("Preencha o nome do documento e a data de emissão.", "erro");
        return;
    }

    const db = obterBancoLocal();
    const paciente = obterPacienteAtivo(db);
    const novoDoc = {
        id: Date.now(),
        usuario_id: paciente?.id || 1,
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
    registrarEventoAuditoria(novoDoc.usuario_id, "ENVIO_DOCUMENTO", "documentos", novoDoc.id, `Arquivo ${nomeArquivo} registrado`);

    event.target.reset();
    renderizarPaginaDocumentos();
    mostrarToast("Documento salvo com sucesso.");
}

function renderizarPaginaMedico() {
    const tbody = document.getElementById("tabelaMedicamentosMedico");
    if (!tbody) return;

    const db = obterBancoLocal();
    tbody.innerHTML = "";

    db.receita_itens.forEach((item, index) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${escaparHtml(item.descricao_original)} (${escaparHtml(item.dosagem)})</strong></td>
            <td>${escaparHtml(item.frequencia)} - ${escaparHtml(item.duracao)}</td>
            <td><span class="badge-pill">${escaparHtml(item.status_farmacia)}</span></td>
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
                    Imprimir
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
    const db = obterBancoLocal();
    const encontrado = db.usuarios.find((u) => u.email.toLowerCase() === email.toLowerCase());
    mostrarToast(encontrado ? `Paciente localizado: ${encontrado.nome}` : `Consulta enviada para ${email}.`);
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
    mostrarToast("Prescrição salva e liberada para a farmácia.");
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
    mostrarToast(`Status atualizado: ${novoStatus}`);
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
        div.innerHTML = `
            <div>
                <strong>${escaparHtml(usr.nome)} (${escaparHtml(usr.email)})</strong>
                <span>Perfil: ${escaparHtml(obterPerfilLabel(usr))} | Status: ${escaparHtml(usr.status)} | Criado em: ${escaparHtml(usr.criado_em)}</span>
            </div>
            <span class="badge-pill">ID: ${escaparHtml(usr.id)}</span>
        `;
        listaUsuarios.appendChild(div);
    });

    tbodyAuditoria.innerHTML = "";
    db.auditoria.forEach((ev) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>#${escaparHtml(ev.id)}</td>
            <td>usr_${escaparHtml(ev.usuario_id)}</td>
            <td><strong>${escaparHtml(ev.acao)}</strong></td>
            <td>${escaparHtml(ev.entidade)} (#${escaparHtml(ev.entidade_id)})</td>
            <td>${escaparHtml(ev.data_hora)}</td>
            <td>${escaparHtml(ev.detalhes)}</td>
        `;
        tbodyAuditoria.appendChild(tr);
    });
}

function registrarUsuarioPeloRH(event) {
    event.preventDefault();
    limparErro("erroRH");

    const nome = document.getElementById("rhNome").value.trim();
    const email = document.getElementById("rhEmail").value.trim();
    const senha = document.getElementById("rhSenha")?.value || "SenhaInicial123";
    const perfil = document.getElementById("rhTipoUsuario")?.value || "paciente";
    const crm = document.getElementById("rhCrm")?.value.trim() || "";
    const ufCrm = document.getElementById("rhUfCrm")?.value.trim().toUpperCase() || "";
    const especialidade = document.getElementById("rhEspecialidade")?.value.trim() || "";
    const matricula = document.getElementById("rhMatricula")?.value.trim() || "";
    const setor = document.getElementById("rhSetor")?.value.trim() || "";

    if (nome.length < 3 || !validarEmail(email)) {
        exibirErro("erroRH", "Preencha o nome completo e um e-mail válido.");
        return;
    }

    if (senha.length < 8) {
        exibirErro("erroRH", "A senha inicial deve ter no mínimo 8 caracteres.");
        return;
    }

    if (perfil === "medico" && (!crm || !ufCrm)) {
        exibirErro("erroRH", "Para cadastrar um médico, informe o CRM e a UF.");
        return;
    }

    const db = obterBancoLocal();
    if (db.usuarios.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        exibirErro("erroRH", "Já existe um usuário cadastrado com este e-mail.");
        return;
    }

    const novoUsuario = montarObjetoUsuario({ nome, email, perfil, crm, ufCrm, especialidade, matricula, setor });
    db.usuarios.push(novoUsuario);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/usuarios/registro", { ...novoUsuario, password: senha });
    registrarEventoAuditoria(3, "CRIACAO_CONTA_PELO_RH", "usuarios", novoUsuario.id, `RH registrou ${email} (${perfil.toUpperCase()})`);

    event.target.reset();
    selecionarPerfilRH("paciente");
    renderizarPaginaRH();
    mostrarToast(`Usuário ${perfil.toUpperCase()} cadastrado com sucesso.`);
}

function carregarHistoricoAuditoriaRota() {
    const db = obterBancoLocal();
    chamarRotaAPI("GET", "/api/rh/auditoria", { total_eventos: db.auditoria.length });
    renderizarPaginaRH();
    mostrarToast("Histórico de auditoria atualizado.");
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
                <strong>#${escaparHtml(ch.id)} - ${escaparHtml(ch.assunto)}</strong>
                <span>Solicitante: ${escaparHtml(ch.nome || "Usuário")} (${escaparHtml(ch.email)}) | Categoria: ${escaparHtml(ch.categoria)}</span>
            </div>
            <span class="badge-pill">${escaparHtml(ch.status)}</span>
        `;
        container.appendChild(div);
    });
}

function enviarChamadoSuporte(event) {
    event.preventDefault();
    limparErro("erroSuporte");

    const nomeEl = document.getElementById("supNome");
    const nome = nomeEl ? nomeEl.value.trim() : "Usuário";
    const email = document.getElementById("supEmail").value.trim();
    const categoria = document.getElementById("supCategoria").value;
    const assunto = document.getElementById("supAssunto").value.trim();
    const mensagem = document.getElementById("supMensagem").value.trim();

    if (nome.length < 3) {
        exibirErro("erroSuporte", "Informe seu nome para identificação do chamado.");
        return;
    }

    if (!validarEmail(email)) {
        exibirErro("erroSuporte", "Informe um e-mail válido para retorno do suporte.");
        return;
    }

    if (assunto.length < 4 || mensagem.length < 8) {
        exibirErro("erroSuporte", "Preencha o assunto e descreva sua solicitação detalhadamente.");
        return;
    }

    const db = obterBancoLocal();
    const novoChamado = {
        id: Date.now(),
        nome: nome,
        email: email,
        categoria: categoria,
        assunto: assunto,
        mensagem: mensagem,
        status: "Enviado ao Suporte"
    };

    db.chamados_suporte.unshift(novoChamado);
    salvarBancoLocal(db);

    chamarRotaAPI("POST", "/api/suporte/chamados", novoChamado);
    registrarEventoAuditoria(1, "ABERTURA_CHAMADO_SUPORTE", "suporte", novoChamado.id, `Chamado aberto: ${assunto}`);

    event.target.reset();
    renderizarPaginaSuporte();
    mostrarToast("Chamado registrado e enviado ao suporte.");
}

document.addEventListener("DOMContentLoaded", () => {
    aplicarTemaSalvo();
    atualizarCabecalhoUsuario();
    renderizarBarraAdmin();
    renderizarPaginaAdmin();
    inicializarPaginaRedefinirSenha();
    renderizarDashboard();
    renderizarPaginaProntuario();
    renderizarPaginaMedicamentos();
    renderizarPaginaExames();
    renderizarPaginaDocumentos();
    renderizarPaginaMedico();
    renderizarPaginaRH();
    renderizarPaginaSuporte();
});