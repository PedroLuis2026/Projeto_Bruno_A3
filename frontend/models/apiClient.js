// ==========================================
// MODEL: CLIENTE HTTP, SESSÃO JWT E DOWNLOADS
// ==========================================

const API_BASE = "http://127.0.0.1:5000";

let usuarioAtualMemoria = null;
let cnsAtualMemoria = "";
let cnsVisivel = false;

function getAccessToken() {
    return sessionStorage.getItem("access_token");
}

function getRefreshToken() {
    return sessionStorage.getItem("refresh_token");
}

function salvarTokens(accessToken, refreshToken) {
    if (accessToken) sessionStorage.setItem("access_token", accessToken);
    if (refreshToken) sessionStorage.setItem("refresh_token", refreshToken);
}

function limparSessaoLocal() {
    usuarioAtualMemoria = null;
    cnsAtualMemoria = "";
    cnsVisivel = false;
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem("refresh_token");
    sessionStorage.removeItem("user_display_name");
    localStorage.removeItem("bancoProntuarioV3");
    localStorage.removeItem("bancoProntuarioV4");
}

async function renovarAccessToken() {
    const refresh = getRefreshToken();
    if (!refresh) return false;

    try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
            method: "POST",
            headers: { Authorization: `Bearer ${refresh}` }
        });
        if (!res.ok) {
            limparSessaoLocal();
            window.location.href = "index.html";
            return false;
        }
        const data = await res.json();
        if (data.access_token) {
            sessionStorage.setItem("access_token", data.access_token);
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

async function apiRequest(rota, { method = "GET", body = null, isFormData = false, auth = true } = {}) {
    const buildHeaders = () => {
        const headers = {};
        if (!isFormData && body !== null) headers["Content-Type"] = "application/json";
        if (auth && getAccessToken()) headers["Authorization"] = `Bearer ${getAccessToken()}`;
        return headers;
    };

    const execute = () =>
        fetch(`${API_BASE}${rota}`, {
            method,
            headers: buildHeaders(),
            body: body === null ? null : isFormData ? body : JSON.stringify(body)
        });

    let res = await execute();
    if (res.status === 401 && auth && getRefreshToken() && (await renovarAccessToken())) {
        res = await execute();
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const erro = new Error(data.description || data.msg || data.message || `Erro HTTP ${res.status}`);
        erro.status = res.status;
        erro.data = data;
        throw erro;
    }
    return data;
}

async function fetchBlobAutenticado(rota, { method = "GET", body = null } = {}) {
    const execute = () => {
        const headers = {};
        if (body !== null) headers["Content-Type"] = "application/json";
        if (getAccessToken()) headers["Authorization"] = `Bearer ${getAccessToken()}`;
        return fetch(`${API_BASE}${rota}`, {
            method,
            headers,
            body: body === null ? null : JSON.stringify(body)
        });
    };

    let res = await execute();
    if (res.status === 401 && getRefreshToken() && (await renovarAccessToken())) {
        res = await execute();
    }

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.description || err.msg || `Erro HTTP ${res.status}`);
    }
    return res;
}

async function abrirPdfDaRota(rota, { method = "GET", body = null } = {}) {
    try {
        const res = await fetchBlobAutenticado(rota, { method, body });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const win = window.open(url, "_blank");
        if (!win) {
            const a = document.createElement("a");
            a.href = url;
            a.download = "documento_veris_saude.pdf";
            a.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        if (typeof mostrarToast === "function") mostrarToast("PDF gerado com sucesso.");
    } catch (erro) {
        if (typeof mostrarToast === "function") {
            mostrarToast(erro.message || "Falha ao gerar PDF.", "erro");
        }
    }
}

async function solicitarImpressao(entidade, entidadeId = null, salvar = false) {
    await abrirPdfDaRota("/impressao/gerar", {
        method: "POST",
        body: { entidade, entidade_id: entidadeId, salvar }
    });
}

async function baixarArquivoDocumento(docId, nomeFallback = "documento") {
    try {
        const res = await fetchBlobAutenticado(`/documentos/${docId}/download`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nomeFallback;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        if (typeof mostrarToast === "function") mostrarToast("Download iniciado.");
    } catch (erro) {
        if (typeof mostrarToast === "function") {
            mostrarToast(erro.message || "Não foi possível baixar o arquivo.", "erro");
        }
    }
}
