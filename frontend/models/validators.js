// ==========================================
// MODEL: VALIDADORES, FORMATADORES E SANITIZAÇÃO
// ==========================================

function escaparHtml(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function extrairEmail(emailObj) {
    if (!emailObj) return "";
    if (typeof emailObj === "string") return emailObj;
    return emailObj.email_name || emailObj.email || "";
}

function formatarDataHora(valor) {
    if (!valor) return "-";
    const d = new Date(valor);
    return Number.isNaN(d.getTime()) ? String(valor) : d.toLocaleString("pt-BR");
}

function formatarData(valor) {
    if (!valor) return "-";
    const d = new Date(valor);
    return Number.isNaN(d.getTime()) ? String(valor) : d.toLocaleDateString("pt-BR");
}

function mascararCns(cns) {
    const limpo = String(cns || "").replace(/\D/g, "");
    if (limpo.length < 7) return limpo || "Não cadastrado";
    return `${limpo.slice(0, 3)} ${"•".repeat(limpo.length - 7)} ${limpo.slice(-4)}`;
}

function validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function validarSenhaForte(senha) {
    return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(senha);
}

function validarNomeCadastro(nome) {
    const limpo = nome.trim();
    const apenasLetras = limpo.replace(/\s+/g, "");
    return /^[A-Za-zÀ-ÖØ-öø-ÿ\s]+$/.test(limpo) && apenasLetras.length >= 6;
}

function montarPayloadRegistro({
    complement,
    name,
    email,
    password,
    crm,
    ufCrm,
    especialidade,
    crf,
    ufCrf,
    cnpj,
    nomeEstabelecimento
}) {
    if (!validarNomeCadastro(name)) {
        throw new Error("O nome deve ter no mínimo 6 letras, sem números ou símbolos.");
    }
    if (!validarEmail(email)) {
        throw new Error("Informe um e-mail válido.");
    }
    if (!validarSenhaForte(password)) {
        throw new Error("A senha deve ter no mínimo 8 caracteres, 1 maiúscula, 1 minúscula e 1 número.");
    }

    const payload = {
        complement,
        name: name.trim(),
        email: email.trim(),
        password,
        aceite_termos: true,
        versao_termo: "1.0"
    };

    if (complement === "medico") {
        const crmLimpo = (crm || "").replace(/\D/g, "");
        const ufLimpa = (ufCrm || "").trim().toUpperCase();
        if (crmLimpo.length < 4 || crmLimpo.length > 10 || !/^[A-Z]{2}$/.test(ufLimpa)) {
            throw new Error("Para médico, informe um CRM (4 a 10 dígitos) e UF válida (2 letras).");
        }
        payload.dados_medico = {
            crm: crmLimpo,
            uf_crm: ufLimpa,
            especialidade: (especialidade || "Clínica Geral").trim()
        };
    }

    if (complement === "farmacia") {
        const crfLimpo = (crf || "").replace(/\D/g, "");
        const ufLimpa = (ufCrf || "").trim().toUpperCase();
        const cnpjLimpo = (cnpj || "").replace(/\D/g, "");
        if (crfLimpo.length < 4 || crfLimpo.length > 10 || !/^[A-Z]{2}$/.test(ufLimpa)) {
            throw new Error("Para farmácia, informe um CRF (4 a 10 dígitos) e UF válida (2 letras).");
        }
        if (cnpjLimpo && cnpjLimpo.length !== 14) {
            throw new Error("O CNPJ, quando informado, deve conter exatamente 14 dígitos.");
        }
        if (!(nomeEstabelecimento || "").trim()) {
            throw new Error("Informe o nome do estabelecimento da farmácia.");
        }
        payload.dados_farmacia = {
            crf: crfLimpo,
            uf_crf: ufLimpa,
            nome_estabelecimento: nomeEstabelecimento.trim()
        };
        if (cnpjLimpo) payload.dados_farmacia.cnpj = cnpjLimpo;
    }

    return payload;
}
