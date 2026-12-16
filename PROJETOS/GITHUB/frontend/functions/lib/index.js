"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listarHorariosSecullum = exports.sincronizarAfastamentoSecullum = exports.listarAfastamentosSecullum = exports.enviarJustificativasSecullum = exports.levantarJustificativasSecullum = exports.pontoPerformance = exports.enviarSolicitacaoClassificacao = exports.conferirCodigoClassificacao = exports.codigoClassificacao = exports.verSenhaDP = exports.trocarMinhaSenhaDP = exports.conferirSenhaDP = exports.gravarAcessosDP = exports.entrarDP = exports.consultarFlagsSecullumPostPiloto = exports.consultarFlagsSecullumPagina = exports.consultarFlagsSecullum30OutTeste = exports.atualizarObservacaoSecullum = exports.atualizarFlagsSecullum = exports.atualizarFlagsSecullumTeste = exports.simularAlteracaoFlagsSecullum = exports.diagnosticarAcessoInternoSecullum = exports.conferirFlagsSecullumTeste = exports.prepararAlteracaoNeutroSecullum = exports.enviarBatidaSecullum = exports.obterBatidasSecullum = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const permissaoDP_1 = require("./permissaoDP");
// Credenciais ficam nos SECRETS do Functions (nunca no código/frontend).
const SECULLUM_USERNAME = (0, params_1.defineSecret)("SECULLUM_USERNAME");
const SECULLUM_PASSWORD = (0, params_1.defineSecret)("SECULLUM_PASSWORD");
const SECULLUM_BANK_ID = (0, params_1.defineSecret)("SECULLUM_BANK_ID");
const AUTH_URL = "https://autenticador.secullum.com.br";
const BASE_URL = "https://pontowebintegracaoexterna.secullum.com.br";
const CLIENT_ID = "3";
async function getToken() {
    const body = new URLSearchParams({
        grant_type: "password",
        username: SECULLUM_USERNAME.value(),
        password: SECULLUM_PASSWORD.value(),
        client_id: CLIENT_ID,
    });
    const resp = await fetch(`${AUTH_URL}/Token`, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
        },
        body,
    });
    if (!resp.ok) {
        throw new https_1.HttpsError("unavailable", `Falha na autenticação com o Secullum (${resp.status}).`);
    }
    const data = (await resp.json());
    if (!data.access_token) {
        throw new https_1.HttpsError("unavailable", "Secullum não retornou token.");
    }
    return data.access_token;
}
async function apiGet(path, token, params) {
    const url = new URL(`${BASE_URL}${path}`);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    const resp = await fetch(url, {
        headers: {
            Authorization: `Bearer ${token}`,
            secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
            Accept: "application/json",
            "Accept-Language": "pt-BR",
        },
    });
    if (!resp.ok) {
        throw new https_1.HttpsError("unavailable", `Secullum retornou ${resp.status}.`);
    }
    return (await resp.json());
}
async function apiPost(path, token, body) {
    const resp = await fetch(`${BASE_URL}${path}`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
            "Content-Type": "application/json",
            Accept: "application/json",
            "Accept-Language": "pt-BR",
        },
        body: JSON.stringify(body),
    });
    const raw = await resp.text();
    let data = null;
    try {
        data = raw ? JSON.parse(raw) : null;
    }
    catch (_e) {
        data = null;
    }
    return { ok: resp.ok, status: resp.status, data, raw };
}
// Extrai uma mensagem amigável do corpo de erro do Secullum.
function extractSecullumError(data, raw) {
    if (Array.isArray(data)) {
        const msgs = data
            .map((e) => {
            const obj = e;
            return (obj?.Message ?? obj?.message);
        })
            .filter(Boolean);
        if (msgs.length)
            return msgs.join(" ");
    }
    const obj = data;
    if (obj?.Message)
        return String(obj.Message);
    if (obj?.message)
        return String(obj.message);
    if (raw && raw.trim())
        return raw.trim().slice(0, 300);
    return "Não foi possível registrar a jornada no Secullum.";
}
const onlyDigits = (v) => String(v ?? "").replace(/\D/g, "");
const toNum = (v) => {
    if (v === null || v === undefined || v === "")
        return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};
// Extrai HH:mm de "HH:mm", "HH-mm", ISO datetime ou "dd/MM/yyyy HH:mm".
function normalizeHora(v) {
    const s = String(v ?? "").trim();
    if (!s)
        return "";
    let timePart = s;
    if (s.includes("T"))
        timePart = s.split("T")[1] || "";
    else if (s.includes(" "))
        timePart = s.split(" ").pop() || "";
    const m = timePart.match(/^(\d{1,2})[:-](\d{2})/);
    if (m)
        return `${m[1].padStart(2, "0")}:${m[2]}`;
    const m2 = s.match(/\b(\d{1,2}):(\d{2})\b/);
    if (m2)
        return `${m2[1].padStart(2, "0")}:${m2[2]}`;
    return "";
}
// Mapeia a Origem do Secullum (FonteDados) para o código de cor da UI.
// Enum Origem: 0 Desconhecido, 1 RelogioPonto, 2 IncluidoManualmente, 3 PreAssinalado,
// 4 Checkin, 5 CentralFuncionarioWeb, 6 CentralFuncionarioApp, 7 AppOffline, 8 IntegracaoExterna.
function classifyOrigem(origem) {
    switch (origem) {
        case 8:
            return "api";
        case 2:
            return "manual";
        case 3:
            return "automatico";
        case 4:
        case 6:
        case 7:
            return "celular";
        case 1:
        case 5:
            return "computador";
        default:
            return "secullum";
    }
}
// Acesso case-insensitive a um campo do objeto retornado pela API.
function pickField(row, keys) {
    const lower = {};
    for (const k of Object.keys(row))
        lower[k.toLowerCase()] = row[k];
    for (const key of keys) {
        const v = lower[key.toLowerCase()];
        if (v !== undefined && v !== null && v !== "")
            return v;
    }
    return undefined;
}
// "+01:33" / "00:45" do cartão ponto → "01:33" / "00:45"; vazio, zero ou
// negativo → "" (o DP só usa ajuste/abono positivo). 03/12/2026.
const horaPositivaSecullum = (valor) => {
    const m = String(valor ?? "").trim().match(/^\+?(\d{1,3}):([0-5]\d)/);
    if (!m)
        return "";
    const hora = `${m[1].padStart(2, "0")}:${m[2]}`;
    return /^0+:00$/.test(hora) ? "" : hora;
};
/**
 * Callable: recebe { data: "YYYY-MM-DD" } e devolve as batidas do dia
 * já relacionadas ao funcionário (com CPF) — os 4 horários por CPF.
 */
exports.obterBatidasSecullum = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [
        SECULLUM_USERNAME,
        SECULLUM_PASSWORD,
        SECULLUM_BANK_ID,
    ],
}, async (request) => {
    // 04/11/2026: devolve nome, CPF e batidas de todos; só para quem entrou no DP.
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "view");
    const data = request.data?.data;
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        throw new https_1.HttpsError("invalid-argument", "Informe 'data' no formato YYYY-MM-DD.");
    }
    const token = await getToken();
    // Consulta funcionários.
    const funcs = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    const byId = new Map();
    (funcs || []).forEach((f) => {
        byId.set(f.Id, f);
    });
    // Consulta batidas da data selecionada.
    const batidas = await apiGet("/IntegracaoExterna/Batidas", token, {
        dataInicio: data,
        dataFim: data,
    });
    // =====================================================
    // DIAGNÓSTICO 1 - ESTRUTURA DOS CAMPOS
    // =====================================================
    if (Array.isArray(batidas)) {
        const campos = [
            ...new Set(batidas.flatMap((registro) => Object.keys(registro))),
        ].sort();
        console.log("[SECULLUM_SCHEMA_DIAGNOSTICO]", {
            data,
            quantidadeRegistros: batidas.length,
            camposDisponiveis: campos,
            camposRelacionados: campos.filter((campo) => /neutro|compensad|folga|ajuste|dia|observ/i.test(campo)),
        });
    }
    // =====================================================
    // DIAGNÓSTICO 2 - VALORES DE NEUTRO / COMPENSADO / FOLGA
    // =====================================================
    // Registra apenas quantidades, sem CPF,
    // nomes ou horários dos funcionários.
    const distribuir = (campo) => {
        const contagem = {
            verdadeiro: 0,
            falso: 0,
            nulo: 0,
            outro: 0,
        };
        for (const registro of batidas || []) {
            const valor = registro[campo];
            if (valor === true) {
                contagem.verdadeiro++;
            }
            else if (valor === false) {
                contagem.falso++;
            }
            else if (valor == null) {
                contagem.nulo++;
            }
            else {
                contagem.outro++;
            }
        }
        return contagem;
    };
    console.log("[SECULLUM_NEUTRO_DIAGNOSTICO]", {
        data,
        total: (batidas || []).length,
        neutro: distribuir("Neutro"),
        compensado: distribuir("Compensado"),
        folga: distribuir("Folga"),
    });
    // =====================================================
    // CONSULTA FONTE DE DADOS
    // =====================================================
    let fontes = [];
    try {
        fontes = await apiGet("/IntegracaoExterna/FonteDados", token, {
            dataInicio: data,
            dataFim: data,
        });
    }
    catch (fonteError) {
        console.error("[Secullum] FonteDados falhou:", fonteError?.message);
        fontes = [];
    }
    // =====================================================
    // DIAGNÓSTICO 3 - ESTRUTURA FONTE DE DADOS
    // =====================================================
    console.log("[SECULLUM_FONTE_DADOS_DIAGNOSTICO]", {
        data,
        quantidadeRegistros: fontes.length,
        camposDisponiveis: [
            ...new Set(fontes.flatMap((registro) => Object.keys(registro))),
        ].sort(),
    });
    // =====================================================
    // IDENTIFICAÇÃO DA ORIGEM DAS MARCAÇÕES
    // =====================================================
    const fonteByCpf = new Map();
    (fontes || []).forEach((row) => {
        const cpf = onlyDigits(pickField(row, [
            "Cpf",
            "FuncionarioCpf",
            "CpfFuncionario",
        ]));
        if (!cpf)
            return;
        const hora = normalizeHora(pickField(row, [
            "Hora",
            "DataHora",
            "HoraMarcacao",
            "Horario",
        ]));
        if (!hora)
            return;
        const code = classifyOrigem(toNum(pickField(row, ["Origem"])));
        const list = fonteByCpf.get(cpf) || [];
        list.push({ hora, code });
        fonteByCpf.set(cpf, list);
    });
    // =====================================================
    // RETORNO PARA O REACT - LÓGICA PRESERVADA
    // =====================================================
    return (batidas || []).map((b) => {
        const f = (byId.get(b.FuncionarioId) || {});
        const cpfDigits = onlyDigits(f.Cpf);
        const fonteList = fonteByCpf.get(cpfDigits) || [];
        const originFor = (val) => {
            const hora = normalizeHora(val);
            if (!hora)
                return "";
            const match = fonteList.find((x) => x.hora === hora);
            if (match)
                return match.code;
            // Marcações sem origem correspondente
            // continuam classificadas como automáticas.
            return "automatico";
        };
        return {
            funcionarioId: b.FuncionarioId ?? null,
            nome: f.Nome ?? null,
            cpf: f.Cpf ?? null,
            cpfDigits,
            numeroFolha: f.NumeroFolha ?? null,
            possuiFoto: f.PossuiFoto ?? null,
            data: b.Data ?? null,
            neutro: typeof b.Neutro === "boolean" ? b.Neutro : null,
            compensado: typeof b.Compensado === "boolean" ? b.Compensado : null,
            // Colunas "Ajuste" e "Abono 2" do cartão ponto (AJUSTE/ABONO no DP).
            ajuste: horaPositivaSecullum(b.Ajuste),
            abono: horaPositivaSecullum(b.Abono2),
            entrada1: b.Entrada1 ?? "",
            saida1: b.Saida1 ?? "",
            entrada2: b.Entrada2 ?? "",
            saida2: b.Saida2 ?? "",
            entrada3: b.Entrada3 ?? "",
            saida3: b.Saida3 ?? "",
            origem: {
                entrada1: originFor(b.Entrada1),
                saida1: originFor(b.Saida1),
                entrada2: originFor(b.Entrada2),
                saida2: originFor(b.Saida2),
            },
            programado: {
                entrada1: b.MemoriaEntrada1 ?? "",
                saida1: b.MemoriaSaida1 ?? "",
                entrada2: b.MemoriaEntrada2 ?? "",
                saida2: b.MemoriaSaida2 ?? "",
            },
        };
    });
});
/**
 * Callable: envia uma batida da Macro Ambiental para o Secullum (produção).
 * POST /IntegracaoExterna/CartaoPonto/Manual — insere/edita 1 coluna.
 */
exports.enviarBatidaSecullum = (0, https_1.onCall)({ region: "southamerica-east1", secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID] }, async (request) => {
    // 04/11/2026: grava no Secullum de produção; o Oficial já abre a sessão do
    // entrarDP (127a936), então a checagem que faltava entra aqui.
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "edit");
    const p = (request.data ?? {});
    const cpf = onlyDigits(p.cpf);
    if (!cpf) {
        throw new https_1.HttpsError("invalid-argument", "CPF do funcionário é obrigatório.");
    }
    if (!p.data || !/^\d{4}-\d{2}-\d{2}$/.test(p.data)) {
        throw new https_1.HttpsError("invalid-argument", "Informe 'data' no formato YYYY-MM-DD.");
    }
    if (!p.hora || !/^\d{1,2}:\d{2}$/.test(p.hora)) {
        throw new https_1.HttpsError("invalid-argument", "Informe 'hora' no formato HH:mm.");
    }
    const colunasValidas = [
        "Entrada1", "Saida1", "Entrada2", "Saida2", "Entrada3",
        "Saida3", "Entrada4", "Saida4", "Entrada5", "Saida5",
    ];
    if (!p.coluna || !colunasValidas.includes(p.coluna)) {
        throw new https_1.HttpsError("invalid-argument", "Coluna inválida.");
    }
    const token = await getToken();
    const res = await apiPost("/IntegracaoExterna/CartaoPonto/Manual", token, {
        Cpf: p.cpf,
        Coluna: p.coluna,
        Data: p.data,
        Hora: p.hora,
        Motivo: p.motivo || "Via API MACRO",
    });
    if (!res.ok) {
        throw new https_1.HttpsError("failed-precondition", extractSecullumError(res.data, res.raw));
    }
    return { ok: true, coluna: p.coluna, hora: p.hora, retorno: res.data ?? null };
});
/**
 * Preparação de teste SEM ESCRITA para Secullum Neutro.
 * Copie este bloco para frontend/functions/src/index.ts, que já importa
 * onCall e HttpsError de firebase-functions/v2/https.
 *
 * NÃO enviar CartaoPonto/Manual: essa operação é de edição/inclusão de batidas,
 * não há contrato confirmado para edição de Neutro por funcionário/data.
 *
 * A função valida a intenção de escrita e retorna um plano auditável.
 * Uma futura implementação real exigirá endpoint/contrato oficial, leitura
 * prévia do registro, autorização robusta e confirmação explícita.
 */
exports.prepararAlteracaoNeutroSecullum = (0, https_1.onCall)({ region: "southamerica-east1" }, async (request) => {
    // As chamadas anteriores à API usaram auth=MISSING nos logs.
    // Esta operação sensível exige sessão Firebase Auth E claim específico.
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Autenticação Firebase necessária para testar alteração no Secullum.");
    }
    if (request.auth.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Usuário sem autorização de alteração de Neutro no Secullum.");
    }
    const data = request.data;
    const cpf = String(data?.cpf ?? "").replace(/\D/g, "");
    const dia = String(data?.data ?? "");
    const neutro = data?.neutro;
    const confirmar = data?.confirmar === true;
    if (cpf.length !== 11 || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || typeof neutro !== "boolean") {
        throw new https_1.HttpsError("invalid-argument", "Informe CPF com 11 dígitos, data AAAA-MM-DD e neutro booleano.");
    }
    // Não registra CPF em logs e não chama o Secullum.
    return {
        mode: "dry-run",
        ok: true,
        enviado: false,
        motivo: "Não existe endpoint confirmado para atualizar Neutro individual no Secullum.",
        dados: { data: dia, neutro, cpfFinal: cpf.slice(-2) },
        confirmacaoSolicitada: confirmar,
    };
});
/**
 * Confere Neutro/Compensado do funcionário 169 em 26/10/2026.
 * IMPORTANTE: somente leitura. NÃO altera o Secullum.
 * Segurança: exige Firebase Authentication e claim administrativa específica.
 */
exports.conferirFlagsSecullumTeste = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "É necessária uma sessão Firebase Auth válida.");
    }
    if (request.auth.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Permissão secullumNeutroWrite necessária.");
    }
    const input = (request.data ?? {});
    const cpf = String(input.cpf ?? "").replace(/\D/g, "");
    const data = String(input.data ?? "");
    const neutro = input.neutro;
    const compensado = input.compensado;
    if (!/^\d{11}$/.test(cpf) || data !== "2026-10-26") {
        throw new https_1.HttpsError("invalid-argument", "Informe um CPF válido e a data do teste (2026-10-26).");
    }
    if (typeof neutro !== "boolean" || typeof compensado !== "boolean") {
        throw new https_1.HttpsError("invalid-argument", "Informe neutro e compensado como booleanos.");
    }
    const token = await getToken();
    const funcionarios = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    const f = funcionarios.find((item) => String(item.Cpf ?? "").replace(/\D/g, "") === cpf);
    if (!f) {
        return { ok: true, modo: "somente-leitura", vinculado: false, precisaPost: false, enviado: false };
    }
    if (String(f.Id) !== "169") {
        throw new https_1.HttpsError("permission-denied", "Teste restrito ao funcionário autorizado no Secullum.");
    }
    const registros = await apiGet("/IntegracaoExterna/Batidas", token, { dataInicio: data, dataFim: data });
    const coincidentes = registros.filter((item) => String(item.FuncionarioId) === String(f.Id));
    if (coincidentes.length !== 1) {
        return {
            ok: false, modo: "somente-leitura", vinculado: true, enviado: false,
            motivo: "Nenhum ou mais de um registro encontrado para o dia. Não é seguro atualizar.",
        };
    }
    const registro = coincidentes[0];
    if (typeof registro.Neutro !== "boolean" || typeof registro.Compensado !== "boolean") {
        throw new https_1.HttpsError("failed-precondition", "Secullum não retornou as duas flags booleanas.");
    }
    const diferencas = {
        neutro: registro.Neutro !== neutro,
        compensado: registro.Compensado !== compensado,
    };
    console.info("[SECULLUM_FLAGS_TESTE]", {
        data, funcionarioId: String(f.Id),
        precisaPost: diferencas.neutro || diferencas.compensado,
        campos: Object.keys(diferencas).filter((k) => diferencas[k]),
        enviado: false,
    });
    return {
        ok: true, modo: "somente-leitura", vinculado: true,
        atual: { neutro: registro.Neutro, compensado: registro.Compensado },
        desejado: { neutro, compensado }, diferencas,
        precisaPost: diferencas.neutro || diferencas.compensado,
        enviado: false,
        motivo: "A API de Integração Externa não documenta atualização dessas flags. Nenhum POST foi efetuado.",
    };
});
exports.diagnosticarAcessoInternoSecullum = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [
        SECULLUM_USERNAME,
        SECULLUM_PASSWORD,
        SECULLUM_BANK_ID,
    ],
}, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "É necessária autenticação Firebase.");
    }
    if (request.auth.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Usuário sem autorização para o diagnóstico.");
    }
    const token = await getToken();
    const url = "https://pontoweb.secullum.com.br" +
        "/Batidas/169/2026-10-26/2026-10-26";
    const response = await fetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
            Accept: "application/json",
        },
    });
    const texto = await response.text();
    let dados = null;
    if (response.ok) {
        try {
            dados = JSON.parse(texto);
        }
        catch {
            throw new https_1.HttpsError("failed-precondition", "API interna retornou resposta que não é JSON.");
        }
    }
    const objeto = dados !== null && typeof dados === "object" && !Array.isArray(dados)
        ? dados
        : null;
    const registros = Array.isArray(dados)
        ? dados
        : Array.isArray(objeto?.lista)
            ? objeto.lista
            : [];
    if (!Array.isArray(dados) && !Array.isArray(objeto?.lista)) {
        throw new https_1.HttpsError("failed-precondition", "API interna não retornou uma lista de registros válida.");
    }
    const registro = registros.find((item) => Number(item.FuncionarioId) === 169 &&
        String(item.Data ?? "").startsWith("2026-10-26"));
    console.info("[SECULLUM_AUTH_DIAGNOSTICO]", {
        httpStatus: response.status,
        registroEncontrado: Boolean(registro),
    });
    return {
        ok: response.ok,
        httpStatus: response.status,
        modo: "somente-leitura",
        enviado: false,
        registroEncontrado: Boolean(registro),
        registro: registro
            ? {
                id: registro.Id,
                funcionarioId: registro.FuncionarioId,
                data: registro.Data,
                neutro: registro.Neutro,
                compensado: registro.Compensado,
                possuiVersao: Boolean(registro.Versao),
            }
            : null,
    };
});
/**
 * Simulação da alteração de Neutro e Compensado.
 * NÃO executa POST.
 * Restrito ao usuário técnico, funcionário 169 e dia 26/10/2026.
 */
exports.simularAlteracaoFlagsSecullum = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [
        SECULLUM_USERNAME,
        SECULLUM_PASSWORD,
        SECULLUM_BANK_ID,
    ],
}, async (request) => {
    const UID_TESTE = "TkdbEBo0WPcVFGM8AsMiDWuaCqG3";
    const FUNCIONARIO_ID = 169;
    const REGISTRO_ID = 502837;
    const DIA = "2026-10-26";
    // Permissão dupla: UID específico e custom claim.
    if (!request.auth ||
        request.auth.uid !== UID_TESTE ||
        request.auth.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Usuário não autorizado para este teste.");
    }
    const token = await getToken();
    const url = `https://pontoweb.secullum.com.br/Batidas/` +
        `${FUNCIONARIO_ID}/${DIA}/${DIA}`;
    const response = await fetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
            Accept: "application/json",
        },
    });
    if (!response.ok) {
        throw new https_1.HttpsError("unavailable", `Consulta Secullum retornou HTTP ${response.status}.`);
    }
    const dados = await response.json();
    const objeto = dados !== null &&
        typeof dados === "object" &&
        !Array.isArray(dados)
        ? dados
        : null;
    const lista = Array.isArray(dados) ? dados : objeto?.lista;
    if (!Array.isArray(lista)) {
        throw new https_1.HttpsError("failed-precondition", "Formato de lista inválido no Secullum.");
    }
    const registros = lista;
    const encontrados = registros.filter((r) => Number(r.Id) === REGISTRO_ID &&
        Number(r.FuncionarioId) === FUNCIONARIO_ID &&
        String(r.Data ?? "").startsWith(DIA));
    if (encontrados.length !== 1) {
        throw new https_1.HttpsError("failed-precondition", "Registro ausente ou duplicado.");
    }
    const atual = encontrados[0];
    if (typeof atual.Neutro !== "boolean" ||
        typeof atual.Compensado !== "boolean" ||
        typeof atual.Versao !== "string" ||
        !atual.Versao) {
        throw new https_1.HttpsError("failed-precondition", "Registro sem flags ou Versao válidas.");
    }
    // Simulação em memória: não modifica o objeto original.
    const preparado = {
        ...atual,
        Neutro: true,
        Compensado: true,
    };
    const camposAlterados = ["Neutro", "Compensado"].filter((campo) => !Object.is(preparado[campo], atual[campo]));
    const camposEsperados = [
        "Neutro",
        "Compensado",
    ];
    const alteracoesValidas = camposAlterados.every((campo) => camposEsperados.includes(campo));
    if (!alteracoesValidas) {
        throw new https_1.HttpsError("failed-precondition", "A simulação detectou alterações inesperadas.");
    }
    console.info("[SECULLUM_FLAGS_DRY_RUN]", {
        funcionarioId: FUNCIONARIO_ID,
        data: DIA,
        camposAlterados,
        enviado: false,
    });
    return {
        ok: true,
        modo: "dry-run",
        enviado: false,
        funcionarioId: FUNCIONARIO_ID,
        registroId: REGISTRO_ID,
        data: DIA,
        atual: {
            neutro: atual.Neutro,
            compensado: atual.Compensado,
        },
        desejado: {
            neutro: preparado.Neutro,
            compensado: preparado.Compensado,
        },
        possuiVersao: true,
        quantidadeCamposOriginais: Object.keys(atual).length,
        camposAlterados,
        payloadPreparado: true,
        observacao: "Simulação concluída. Nenhum POST foi enviado.",
    };
});
/**
 * TESTE ISOLADO: gravação de flags no Secullum via endpoint interno não documentado.
 * Não vincular ao botão Salvar dia do mês nem disponibilizar a usuários comuns.
 * Somente o funcionário 169, registro 502837, em 26/10/2026.
 */
exports.atualizarFlagsSecullumTeste = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    if (request.auth?.uid !== "TkdbEBo0WPcVFGM8AsMiDWuaCqG3" ||
        request.auth?.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Usuário técnico não autorizado.");
    }
    const funcionarioId = 169;
    const registroId = 502837;
    const data = "2026-10-26";
    const token = await getToken();
    const base = "https://pontoweb.secullum.com.br";
    const getUrl = `${base}/Batidas/${funcionarioId}/${data}/${data}`;
    const headers = {
        Authorization: `Bearer ${token}`,
        secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
        Accept: "application/json",
    };
    const lerRegistro = async () => {
        const resposta = await fetch(getUrl, { method: "GET", headers });
        if (!resposta.ok) {
            throw new https_1.HttpsError("unavailable", `GET do Secullum: HTTP ${resposta.status}.`);
        }
        let dados;
        try {
            dados = await resposta.json();
        }
        catch {
            throw new https_1.HttpsError("failed-precondition", "GET não retornou JSON válido.");
        }
        const raiz = dados && typeof dados === "object" && !Array.isArray(dados)
            ? dados : null;
        const lista = Array.isArray(dados) ? dados : raiz?.lista;
        if (!Array.isArray(lista)) {
            throw new https_1.HttpsError("failed-precondition", "GET não retornou lista válida.");
        }
        const encontrados = lista.filter((item) => {
            if (!item || typeof item !== "object" || Array.isArray(item))
                return false;
            const r = item;
            return Number(r.Id) === registroId && Number(r.FuncionarioId) === funcionarioId &&
                String(r.Data ?? "").startsWith(data);
        });
        if (encontrados.length !== 1) {
            throw new https_1.HttpsError("failed-precondition", "Registro de teste ausente ou duplicado.");
        }
        const registro = encontrados[0];
        if (typeof registro.Neutro !== "boolean" ||
            typeof registro.Compensado !== "boolean" ||
            typeof registro.Versao !== "string" || !registro.Versao ||
            Object.keys(registro).length < 80) {
            throw new https_1.HttpsError("failed-precondition", "Registro incompleto ou sem versão/flags.");
        }
        return registro;
    };
    const atual = await lerRegistro();
    const preparado = { ...atual, Neutro: true, Compensado: true };
    const alterados = ["Neutro", "Compensado"].filter((campo) => !Object.is(atual[campo], preparado[campo]));
    const resumo = {
        funcionarioId, registroId, data,
        atual: { neutro: atual.Neutro, compensado: atual.Compensado },
        desejado: { neutro: true, compensado: true },
        possuiVersao: true,
        camposRecebidos: Object.keys(atual).length,
        camposAlterados: alterados,
    };
    const entrada = request.data;
    // A confirmação precisa identificar a operação exata. Sem ela, é só leitura.
    const confirmar = entrada?.confirmar === true &&
        entrada?.confirmacao === "GRAVAR-169-2026-10-26-NEUTRO-COMPENSADO";
    if (!confirmar) {
        return {
            ok: true, modo: "previsualizacao", enviado: false, ...resumo,
            aviso: "Nenhum POST realizado. Para gravar é necessária confirmação explícita."
        };
    }
    // Impede alterar um registro cujas flags já mudaram desde o último teste.
    if (atual.Neutro !== false || atual.Compensado !== false) {
        throw new https_1.HttpsError("failed-precondition", "Estado atual diferente de false/false: POST cancelado.");
    }
    // Validação de alterações locais: somente as duas flags podem diferir.
    const demaisIguais = Object.keys(atual).every((campo) => campo === "Neutro" || campo === "Compensado" ||
        Object.is(atual[campo], preparado[campo]));
    if (!demaisIguais || alterados.length !== 2) {
        throw new https_1.HttpsError("failed-precondition", "Payload contém alterações inesperadas.");
    }
    // ENDPOINT INTERNO: uma única tentativa; nunca repetir automaticamente.
    let post;
    try {
        post = await fetch(`${base}/Batidas?origem=cartao+ponto`, {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify([preparado]),
        });
    }
    catch {
        throw new https_1.HttpsError("unavailable", "POST sem resposta conclusiva. Confira no Secullum antes de repetir.");
    }
    if (!post.ok) {
        throw new https_1.HttpsError("failed-precondition", `POST interno retornou HTTP ${post.status}. Não repetir sem conferir.`);
    }
    // Verificação independente: sucesso HTTP não significa persistência.
    const depois = await lerRegistro();
    const alteracoesColaterais = Object.keys(atual).filter((campo) => {
        if (campo === "Neutro" || campo === "Compensado" || campo === "Versao")
            return false;
        return JSON.stringify(atual[campo]) !== JSON.stringify(depois[campo]);
    });
    const flagsPersistidas = depois.Neutro === true && depois.Compensado === true;
    console.info("[SECULLUM_FLAGS_POST_TESTE]", {
        funcionarioId, registroId, data, httpStatus: post.status,
        flagsPersistidas, camposDiferentes: alteracoesColaterais,
    });
    return {
        ok: flagsPersistidas && alteracoesColaterais.length === 0,
        modo: "post-controlado",
        enviado: true,
        httpStatus: post.status,
        ...resumo,
        confirmado: { neutro: depois.Neutro, compensado: depois.Compensado },
        flagsPersistidas,
        alteracoesColaterais,
        aviso: flagsPersistidas && alteracoesColaterais.length === 0
            ? "Gravação confirmada pelo GET posterior."
            : "Verificação divergente. NÃO repetir o POST; conferir o registro no Secullum.",
    };
});
/**
 * Atualização de flags por CPF/data para integração com o Controle de Ponto.
 * PILOTO RESTRITO: somente o usuário técnico autorizado.
 * Não disponibilizar a usuários comuns até existir RBAC de produção auditado.
 */
exports.atualizarFlagsSecullum = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    // Sessão do DP (entrarDP) + permissão de editar o Controle de Ponto
    // (antes: só a conta técnica de teste).
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "edit");
    const entrada = (request.data ?? {});
    const cpf = onlyDigits(entrada.cpf);
    const data = entrada.data;
    const neutro = entrada.neutro;
    const compensado = entrada.compensado;
    if (cpf.length !== 11 || typeof data !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
        !Number.isFinite(Date.parse(`${data}T12:00:00Z`)) ||
        new Date(`${data}T12:00:00Z`).toISOString().slice(0, 10) !== data ||
        typeof neutro !== "boolean" || typeof compensado !== "boolean") {
        throw new https_1.HttpsError("invalid-argument", "Informe CPF, data válida e as duas flags booleanas.");
    }
    const token = await getToken();
    const funcionarios = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    if (!Array.isArray(funcionarios)) {
        throw new https_1.HttpsError("failed-precondition", "Lista de funcionários inválida.");
    }
    const cadastros = funcionarios.filter((f) => onlyDigits(f.Cpf) === cpf);
    // Recontratado tem mais de um cadastro com o mesmo CPF (o antigo fica em
    // "Funcionários Demitidos"). Aqui a gravação é por Id (/Batidas/{id}), então
    // dá para mirar só o cadastro ativo com segurança (caso Jefferson, 10/11/2026).
    const vinculados = cadastros.length > 1
        ? cadastros.filter((f) => !pickField(f, ["Demissao", "DataDemissao"]))
        : cadastros;
    if (vinculados.length !== 1 || !Number.isSafeInteger(Number(vinculados[0].Id))) {
        console.warn("[FLAGS_SECULLUM] cadastro não identificado", {
            cpf: `***${cpf.slice(-3)}`, cadastros: cadastros.length, ativos: vinculados.length,
        });
        throw new https_1.HttpsError("failed-precondition", cadastros.length === 0 ? "Funcionário não encontrado no Secullum pelo CPF." :
            vinculados.length > 1 ? "Este CPF tem mais de um cadastro ativo no Secullum. Lance direto no Secullum, no cadastro certo." :
                "CPF não corresponde a um único funcionário ativo no Secullum.");
    }
    const funcionarioId = Number(vinculados[0].Id);
    const base = "https://pontoweb.secullum.com.br";
    const headers = {
        Authorization: `Bearer ${token}`,
        secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
        Accept: "application/json",
    };
    const url = `${base}/Batidas/${funcionarioId}/${data}/${data}`;
    const lerRegistro = async () => {
        const resposta = await fetch(url, { method: "GET", headers });
        if (!resposta.ok) {
            throw new https_1.HttpsError("unavailable", `GET do Secullum retornou HTTP ${resposta.status}.`);
        }
        let dados;
        try {
            dados = await resposta.json();
        }
        catch {
            throw new https_1.HttpsError("failed-precondition", "GET do Secullum sem JSON válido.");
        }
        const raiz = dados && typeof dados === "object" && !Array.isArray(dados)
            ? dados : null;
        const lista = Array.isArray(dados) ? dados : raiz?.lista;
        if (!Array.isArray(lista)) {
            throw new https_1.HttpsError("failed-precondition", "Resposta do Secullum sem lista válida.");
        }
        const encontrados = lista.filter((item) => {
            if (!item || typeof item !== "object" || Array.isArray(item))
                return false;
            const registro = item;
            return Number(registro.FuncionarioId) === funcionarioId &&
                String(registro.Data ?? "").startsWith(data);
        });
        if (encontrados.length !== 1) {
            throw new https_1.HttpsError("failed-precondition", "Dia não possui um registro único no Secullum.");
        }
        const registro = encontrados[0];
        if ((registro.Id === null || registro.Id === undefined || !Number.isSafeInteger(Number(registro.Id)) || Number(registro.Id) < 0) ||
            !(registro.Versao === null || (typeof registro.Versao === "string" && registro.Versao.length > 0)) ||
            typeof registro.Neutro !== "boolean" ||
            typeof registro.Compensado !== "boolean" ||
            Object.keys(registro).length < 80) {
            throw new https_1.HttpsError("failed-precondition", "Registro incompleto para atualização segura.");
        }
        return registro;
    };
    const antes = await lerRegistro();
    const registroId = Number(antes.Id);
    const alterados = ["Neutro", "Compensado"].filter((campo) => !Object.is(antes[campo], campo === "Neutro" ? neutro : compensado));
    if (alterados.length === 0) {
        return {
            ok: true, modo: "sem-alteracao", enviado: false, funcionarioId, registroId, data,
            flagsPersistidas: true, alteracoesColaterais: [],
            confirmado: { neutro: antes.Neutro, compensado: antes.Compensado },
        };
    }
    const preparado = { ...antes, Neutro: neutro, Compensado: compensado };
    const somenteFlags = Object.keys(antes).every((campo) => campo === "Neutro" || campo === "Compensado" ||
        JSON.stringify(antes[campo]) === JSON.stringify(preparado[campo]));
    if (!somenteFlags) {
        throw new https_1.HttpsError("failed-precondition", "Payload altera campos além das flags.");
    }
    // Endpoint interno, não documentado. Nunca realizar retry automático.
    let post;
    try {
        post = await fetch(`${base}/Batidas?origem=cartao+ponto`, {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify([preparado]),
        });
    }
    catch {
        throw new https_1.HttpsError("unavailable", "POST sem resultado conclusivo. Conferir no Secullum antes de repetir.");
    }
    if (!post.ok) {
        throw new https_1.HttpsError("failed-precondition", `POST retornou HTTP ${post.status}. Conferir antes de repetir.`);
    }
    let depois;
    try {
        depois = await lerRegistro();
    }
    catch {
        throw new https_1.HttpsError("unavailable", "POST enviado, mas GET posterior falhou. Conferir manualmente antes de repetir.");
    }
    const alteracoesColaterais = Object.keys(antes).filter((campo) => campo !== "Neutro" && campo !== "Compensado" && campo !== "Versao" && campo !== "Id" &&
        JSON.stringify(antes[campo]) !== JSON.stringify(depois[campo]));
    const flagsPersistidas = depois.Neutro === neutro && depois.Compensado === compensado;
    // Id pode passar de zero para positivo quando o Secullum persiste um registro virtual.
    // Nunca aceitar mudança de identidade/data nem alterações nos horários.
    if (Number(depois.FuncionarioId) !== funcionarioId || !String(depois.Data ?? "").startsWith(data)) {
        throw new https_1.HttpsError("failed-precondition", "Identidade do registro mudou após POST. Verificação manual obrigatória.");
    }
    console.info("[SECULLUM_FLAGS_POST_PILOTO]", {
        funcionarioId, registroId, data, flagsPersistidas,
        alteracoesColaterais, httpStatus: post.status,
    });
    return {
        ok: flagsPersistidas && alteracoesColaterais.length === 0,
        modo: "post-piloto", enviado: true, httpStatus: post.status,
        funcionarioId, registroId, data, flagsPersistidas, alteracoesColaterais,
        confirmado: { neutro: depois.Neutro, compensado: depois.Compensado },
    };
});
/**
 * Observação do dia (coluna "Observações" do cartão ponto) — 03/12/2026.
 * A API de Integração Externa não tem esse campo: usa o mesmo endpoint interno
 * da tela do cartão ponto que já grava Neutro/Compensado (atualizarFlagsSecullum).
 * Conferido no Secullum em 03/12 (funcionário 169, 01/10): o POST da própria tela
 * manda o registro inteiro só com "Observacoes" trocado. Aqui: lê o dia, troca
 * só esse campo, grava e confere que nada além dele mudou.
 * 03/12 (tarde): também AJUSTE ("Ajuste", gravado com sinal "+HH:MM", só positivo)
 * e ABONO ("Abono2", "HH:MM") — mesmos campos que o DP já usava à mão no Secullum.
 * Cada campo é opcional; só os enviados são trocados. Vazio apaga lá.
 */
exports.atualizarObservacaoSecullum = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "edit");
    const entrada = (request.data ?? {});
    const cpf = onlyDigits(entrada.cpf);
    const data = entrada.data;
    const opcional = (v) => (typeof v === "string" ? v.trim() : undefined);
    const observacao = opcional(entrada.observacao);
    const ajuste = opcional(entrada.ajuste);
    const abono = opcional(entrada.abono);
    const horaValida = (v) => v === undefined || v === "" || /^\d{2}:[0-5]\d$/.test(v);
    if (cpf.length !== 11 || typeof data !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
        !Number.isFinite(Date.parse(`${data}T12:00:00Z`)) ||
        new Date(`${data}T12:00:00Z`).toISOString().slice(0, 10) !== data ||
        (observacao === undefined && ajuste === undefined && abono === undefined)) {
        throw new https_1.HttpsError("invalid-argument", "Informe CPF, data válida e o que mudar (observação, ajuste ou abono).");
    }
    if (!horaValida(ajuste) || !horaValida(abono)) {
        throw new https_1.HttpsError("invalid-argument", "Ajuste e abono vão no formato HH:mm (só positivo).");
    }
    if (data < INICIO_JUSTIFICATIVAS_SECULLUM) {
        throw new https_1.HttpsError("failed-precondition", "Dias anteriores à integração não são lançados no Secullum.");
    }
    if (observacao !== undefined && observacao.length > 255) {
        throw new https_1.HttpsError("invalid-argument", "A observação passa de 255 caracteres (limite do Secullum).");
    }
    const token = await getToken();
    const funcionarios = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    if (!Array.isArray(funcionarios)) {
        throw new https_1.HttpsError("failed-precondition", "Lista de funcionários inválida.");
    }
    const cadastros = funcionarios.filter((f) => onlyDigits(f.Cpf) === cpf);
    // Recontratado: mira só o cadastro ativo (gravação por Id, igual às flags).
    const vinculados = cadastros.length > 1
        ? cadastros.filter((f) => !pickField(f, ["Demissao", "DataDemissao"]))
        : cadastros;
    if (vinculados.length !== 1 || !Number.isSafeInteger(Number(vinculados[0].Id))) {
        throw new https_1.HttpsError("failed-precondition", cadastros.length === 0 ? "Funcionário não encontrado no Secullum pelo CPF." :
            vinculados.length > 1 ? "Este CPF tem mais de um cadastro ativo no Secullum. Lance direto no Secullum, no cadastro certo." :
                "CPF não corresponde a um único funcionário ativo no Secullum.");
    }
    const funcionarioId = Number(vinculados[0].Id);
    const base = "https://pontoweb.secullum.com.br";
    const headers = {
        Authorization: `Bearer ${token}`,
        secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
        Accept: "application/json",
    };
    const url = `${base}/Batidas/${funcionarioId}/${data}/${data}`;
    const lerRegistro = async () => {
        const resposta = await fetch(url, { method: "GET", headers });
        if (!resposta.ok) {
            throw new https_1.HttpsError("unavailable", `GET do Secullum retornou HTTP ${resposta.status}.`);
        }
        let dados;
        try {
            dados = await resposta.json();
        }
        catch {
            throw new https_1.HttpsError("failed-precondition", "GET do Secullum sem JSON válido.");
        }
        const raiz = dados && typeof dados === "object" && !Array.isArray(dados)
            ? dados : null;
        const lista = Array.isArray(dados) ? dados : raiz?.lista;
        if (!Array.isArray(lista)) {
            throw new https_1.HttpsError("failed-precondition", "Resposta do Secullum sem lista válida.");
        }
        const encontrados = lista.filter((item) => {
            if (!item || typeof item !== "object" || Array.isArray(item))
                return false;
            const registro = item;
            return Number(registro.FuncionarioId) === funcionarioId &&
                String(registro.Data ?? "").startsWith(data);
        });
        if (encontrados.length !== 1) {
            throw new https_1.HttpsError("failed-precondition", "Dia não possui um registro único no Secullum.");
        }
        const registro = encontrados[0];
        if ((registro.Id === null || registro.Id === undefined || !Number.isSafeInteger(Number(registro.Id)) || Number(registro.Id) < 0) ||
            !(registro.Versao === null || (typeof registro.Versao === "string" && registro.Versao.length > 0)) ||
            !["Observacoes", "Ajuste", "Abono2"].every((campo) => campo in registro && (registro[campo] === null || typeof registro[campo] === "string")) ||
            Object.keys(registro).length < 80) {
            throw new https_1.HttpsError("failed-precondition", "Registro incompleto para atualização segura.");
        }
        return registro;
    };
    const texto = (v) => (typeof v === "string" ? v.trim() : "");
    // Hora do Secullum para comparar: "+01:33" → "01:33"; vazio/"00:00" → "".
    const hora = (v) => {
        const t = texto(v).replace(/^\+/, "");
        return t === "00:00" ? "" : t;
    };
    // Campo do Secullum → valor pedido, valor para gravar e como comparar.
    const pedidos = [
        observacao === undefined ? null : { campo: "Observacoes", alvo: observacao, gravar: observacao, ler: texto },
        ajuste === undefined ? null : { campo: "Ajuste", alvo: hora(ajuste), gravar: hora(ajuste) ? `+${hora(ajuste)}` : null, ler: hora },
        abono === undefined ? null : { campo: "Abono2", alvo: hora(abono), gravar: hora(abono) || null, ler: hora },
    ].filter((p) => p !== null);
    const antes = await lerRegistro();
    const mudar = pedidos.filter((p) => p.ler(antes[p.campo]) !== p.alvo);
    if (mudar.length === 0) {
        return { ok: true, modo: "sem-alteracao", enviado: false, observacaoPersistida: true, alteracoesColaterais: [] };
    }
    const preparado = { ...antes };
    for (const p of mudar)
        preparado[p.campo] = p.gravar;
    // Endpoint interno, não documentado. Nunca realizar retry automático.
    let post;
    try {
        post = await fetch(`${base}/Batidas?origem=cartao+ponto`, {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify([preparado]),
        });
    }
    catch {
        throw new https_1.HttpsError("unavailable", "POST sem resultado conclusivo. Conferir no Secullum antes de repetir.");
    }
    if (!post.ok) {
        throw new https_1.HttpsError("failed-precondition", `POST retornou HTTP ${post.status}. Conferir antes de repetir.`);
    }
    let depois;
    try {
        depois = await lerRegistro();
    }
    catch {
        throw new https_1.HttpsError("unavailable", "POST enviado, mas GET posterior falhou. Conferir manualmente antes de repetir.");
    }
    if (Number(depois.FuncionarioId) !== funcionarioId || !String(depois.Data ?? "").startsWith(data)) {
        throw new https_1.HttpsError("failed-precondition", "Identidade do registro mudou após POST. Verificação manual obrigatória.");
    }
    const trocados = new Set(mudar.map((p) => p.campo));
    const alteracoesColaterais = Object.keys(antes).filter((campo) => !trocados.has(campo) && campo !== "Versao" && campo !== "Id" &&
        JSON.stringify(antes[campo]) !== JSON.stringify(depois[campo]));
    // (nome mantido por compatibilidade com o front de 03/12 manhã)
    const observacaoPersistida = mudar.every((p) => p.ler(depois[p.campo]) === p.alvo);
    console.info("[SECULLUM_OBSERVACAO]", {
        funcionarioId, data, campos: [...trocados], observacaoPersistida, alteracoesColaterais,
        httpStatus: post.status, uid: request.auth?.uid,
    });
    return {
        ok: observacaoPersistida && alteracoesColaterais.length === 0,
        modo: "post", enviado: true, observacaoPersistida, alteracoesColaterais,
    };
});
/**
 * Diagnóstico somente leitura: Secullum funcionário 169, dia 30/10/2026.
 * Não grava flags, batidas ou Firestore. Exige a identidade técnica do piloto.
 * Endpoint interno não documentado, exclusivamente para este teste.
 */
exports.consultarFlagsSecullum30OutTeste = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    if (request.auth?.uid !== "TkdbEBo0WPcVFGM8AsMiDWuaCqG3" ||
        request.auth?.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Identidade técnica de teste necessária.");
    }
    const funcionarioId = 169;
    const data = "2026-10-30";
    const token = await getToken();
    const url = `https://pontoweb.secullum.com.br/Batidas/${funcionarioId}/${data}/${data}`;
    const response = await fetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
            Accept: "application/json",
        },
    });
    if (!response.ok) {
        throw new https_1.HttpsError("unavailable", `GET do Secullum retornou HTTP ${response.status}.`);
    }
    let payload;
    try {
        payload = await response.json();
    }
    catch {
        throw new https_1.HttpsError("failed-precondition", "GET do Secullum não retornou JSON válido.");
    }
    const object = payload && typeof payload === "object" && !Array.isArray(payload)
        ? payload : null;
    const lista = Array.isArray(payload) ? payload : object?.lista;
    if (!Array.isArray(lista)) {
        throw new https_1.HttpsError("failed-precondition", "GET do Secullum não retornou lista.");
    }
    const correspondentes = lista.filter((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item))
            return false;
        const registro = item;
        return Number(registro.FuncionarioId) === funcionarioId &&
            String(registro.Data ?? "").startsWith(data);
    });
    if (correspondentes.length > 1) {
        throw new https_1.HttpsError("failed-precondition", "Mais de um registro para o funcionário/data.");
    }
    const registro = correspondentes[0];
    if (registro && (typeof registro.Neutro !== "boolean" ||
        typeof registro.Compensado !== "boolean")) {
        throw new https_1.HttpsError("failed-precondition", "Flags ausentes ou inválidas no registro.");
    }
    return {
        ok: true,
        modo: "somente-leitura",
        enviado: false,
        data,
        funcionarioId,
        encontrado: Boolean(registro),
        quantidadeRegistros: correspondentes.length,
        registroId: registro ? Number(registro.Id) : null,
        neutro: registro ? registro.Neutro : null,
        compensado: registro ? registro.Compensado : null,
        possuiVersao: registro ? Boolean(registro.Versao) : false,
    };
});
/**
 * Consulta complementar SOMENTE DE LEITURA para as flags dos CPFs da pagina atual.
 * A API externa omite registros virtuais (Id=0) de datas sem batidas; a consulta
 * interna pode devolver Neutro/Compensado mesmo nesses casos.
 * Nao cria registros, nao atualiza batidas e nao executa POST no Secullum.
 * Piloto: resposta minima, no maximo 15 CPFs por chamada.
 */
exports.consultarFlagsSecullumPagina = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    // 04/11/2026: consulta Neutro/Compensado por CPF; só para quem entrou no DP.
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "view");
    const entrada = (request.data ?? {});
    const dia = entrada.data;
    const rawCpfs = entrada.cpfs;
    if (typeof dia !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dia) ||
        !Number.isFinite(Date.parse(`${dia}T12:00:00Z`)) ||
        new Date(`${dia}T12:00:00Z`).toISOString().slice(0, 10) !== dia ||
        !Array.isArray(rawCpfs) || rawCpfs.length < 1 || rawCpfs.length > 15 ||
        rawCpfs.some((cpf) => typeof cpf !== "string" || !/^\d{11}$/.test(cpf))) {
        throw new https_1.HttpsError("invalid-argument", "Informe data valida e de 1 a 15 CPFs com 11 digitos.");
    }
    const cpfs = [...new Set(rawCpfs)];
    const token = await getToken();
    const funcionarios = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    if (!Array.isArray(funcionarios)) {
        throw new https_1.HttpsError("unavailable", "Lista de funcionarios invalida.");
    }
    const idsPorCpf = new Map();
    for (const funcionario of funcionarios) {
        const cpf = onlyDigits(funcionario.Cpf);
        const id = Number(funcionario.Id);
        if (!cpf || !Number.isSafeInteger(id) || id <= 0)
            continue;
        const ids = idsPorCpf.get(cpf) ?? [];
        ids.push(id);
        idsPorCpf.set(cpf, ids);
    }
    const consultar = async (cpf) => {
        const ids = idsPorCpf.get(cpf) ?? [];
        if (ids.length !== 1)
            return { cpfDigits: cpf, encontrado: false };
        const funcionarioId = ids[0];
        const url = `https://pontoweb.secullum.com.br/Batidas/${funcionarioId}/${dia}/${dia}`;
        try {
            const resposta = await fetch(url, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${token}`,
                    secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
                    Accept: "application/json",
                },
            });
            if (!resposta.ok)
                return { cpfDigits: cpf, encontrado: false };
            const corpo = await resposta.json();
            const raiz = corpo && typeof corpo === "object" && !Array.isArray(corpo)
                ? corpo : null;
            const lista = Array.isArray(corpo) ? corpo : raiz?.lista;
            if (!Array.isArray(lista))
                return { cpfDigits: cpf, encontrado: false };
            const registros = lista.filter((item) => {
                if (!item || typeof item !== "object" || Array.isArray(item))
                    return false;
                const row = item;
                return Number(row.FuncionarioId) === funcionarioId &&
                    String(row.Data ?? "").startsWith(dia);
            });
            if (registros.length !== 1)
                return { cpfDigits: cpf, encontrado: false };
            const row = registros[0];
            if (typeof row.Neutro !== "boolean" || typeof row.Compensado !== "boolean") {
                return { cpfDigits: cpf, encontrado: false };
            }
            return {
                cpfDigits: cpf, encontrado: true,
                neutro: row.Neutro,
                compensado: row.Compensado,
            };
        }
        catch {
            return { cpfDigits: cpf, encontrado: false };
        }
    };
    // Tres pedidos simultaneos para evitar sobrecarga no endpoint interno.
    const resultados = [];
    for (let i = 0; i < cpfs.length; i += 3) {
        resultados.push(...await Promise.all(cpfs.slice(i, i + 3).map(consultar)));
    }
    return { ok: true, modo: "somente-leitura", data: dia, resultados };
});
/**
 * Previsualizacao de POST para o funcionario ID 169, com data selecionavel.
 * Retorna somente informacoes minimas; nao altera Secullum.
 * Nao enviar payload de registro completo ao browser.
 */
exports.consultarFlagsSecullumPostPiloto = (0, https_1.onCall)({
    region: "southamerica-east1",
    secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID],
}, async (request) => {
    if (request.auth?.uid !== "TkdbEBo0WPcVFGM8AsMiDWuaCqG3" ||
        request.auth?.token.secullumNeutroWrite !== true) {
        throw new https_1.HttpsError("permission-denied", "Conta tecnica nao autorizada.");
    }
    const dia = request.data?.data;
    if (typeof dia !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dia) ||
        !Number.isFinite(Date.parse(`${dia}T12:00:00Z`)) ||
        new Date(`${dia}T12:00:00Z`).toISOString().slice(0, 10) !== dia) {
        throw new https_1.HttpsError("invalid-argument", "Data invalida.");
    }
    const token = await getToken();
    const resposta = await fetch(`https://pontoweb.secullum.com.br/Batidas/169/${dia}/${dia}`, {
        headers: {
            Authorization: `Bearer ${token}`,
            secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
            Accept: "application/json",
        },
    });
    if (!resposta.ok)
        throw new https_1.HttpsError("unavailable", `GET do Secullum retornou HTTP ${resposta.status}.`);
    const payload = await resposta.json();
    const obj = payload && typeof payload === "object" && !Array.isArray(payload)
        ? payload : null;
    const lista = Array.isArray(payload) ? payload : obj?.lista;
    if (!Array.isArray(lista))
        throw new https_1.HttpsError("failed-precondition", "Resposta sem lista.");
    const registros = lista.filter((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item))
            return false;
        const reg = item;
        return Number(reg.FuncionarioId) === 169 && String(reg.Data ?? "").startsWith(dia);
    });
    if (registros.length !== 1) {
        return {
            ok: true, data: dia, encontrado: false, quantidadeRegistros: registros.length,
            podePost: false, motivo: "Registro ausente ou ambiguo."
        };
    }
    const reg = registros[0];
    const id = Number(reg.Id);
    const versaoValida = typeof reg.Versao === "string" && reg.Versao.length > 0;
    const camposValidos = typeof reg.Neutro === "boolean" && typeof reg.Compensado === "boolean";
    const completo = Object.keys(reg).length >= 80;
    const podePost = Number.isSafeInteger(id) && id >= 0 &&
        (reg.Versao === null || versaoValida) && camposValidos && completo;
    return {
        ok: true, data: dia, encontrado: true, quantidadeRegistros: 1,
        funcionarioId: 169, registroId: id, possuiVersao: versaoValida,
        camposRecebidos: Object.keys(reg).length,
        neutro: camposValidos ? reg.Neutro : null,
        compensado: camposValidos ? reg.Compensado : null,
        podePost,
        motivo: podePost ? "Registro completo elegivel para teste controlado (inclui Id=0)." :
            "Registro incompleto, sem flags ou com identificador invalido. POST bloqueado.",
    };
});
var entrarDP_1 = require("./entrarDP");
Object.defineProperty(exports, "entrarDP", { enumerable: true, get: function () { return entrarDP_1.entrarDP; } });
var acessosDP_1 = require("./acessosDP");
Object.defineProperty(exports, "gravarAcessosDP", { enumerable: true, get: function () { return acessosDP_1.gravarAcessosDP; } });
var senhasDP_1 = require("./senhasDP");
Object.defineProperty(exports, "conferirSenhaDP", { enumerable: true, get: function () { return senhasDP_1.conferirSenhaDP; } });
Object.defineProperty(exports, "trocarMinhaSenhaDP", { enumerable: true, get: function () { return senhasDP_1.trocarMinhaSenhaDP; } });
Object.defineProperty(exports, "verSenhaDP", { enumerable: true, get: function () { return senhasDP_1.verSenhaDP; } });
var classificacao_1 = require("./classificacao");
Object.defineProperty(exports, "codigoClassificacao", { enumerable: true, get: function () { return classificacao_1.codigoClassificacao; } });
Object.defineProperty(exports, "conferirCodigoClassificacao", { enumerable: true, get: function () { return classificacao_1.conferirCodigoClassificacao; } });
Object.defineProperty(exports, "enviarSolicitacaoClassificacao", { enumerable: true, get: function () { return classificacao_1.enviarSolicitacaoClassificacao; } });
var pontoPerformance_1 = require("./pontoPerformance");
Object.defineProperty(exports, "pontoPerformance", { enumerable: true, get: function () { return pontoPerformance_1.pontoPerformance; } });
// SÓ LEITURA (27/10/2026): levantamento para o envio automático das
// situações do Ponto (falta, folga, férias, afastamento, atestado) ao
// Secullum. Devolve as justificativas cadastradas e, dos últimos dias, como
// justificativas/afastamentos aparecem — apenas contagens, sem nomes/CPF.
exports.levantarJustificativasSecullum = (0, https_1.onCall)({ region: "southamerica-east1", secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID] }, async (request) => {
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "view");
    const token = await getToken();
    const hoje = new Date();
    const iso = (dias) => new Date(hoje.getTime() + dias * 86400000).toISOString().slice(0, 10);
    const justificativas = await apiGet("/IntegracaoExterna/Justificativas", token, {});
    const contar = (mapa, chave) => {
        mapa[chave] = (mapa[chave] || 0) + 1;
    };
    const afastamentosPorTipo = {};
    let camposAfastamento = [];
    try {
        const afastamentos = await apiGet("/IntegracaoExterna/FuncionariosAfastamentos", token, { dataInicio: iso(-90), dataFim: iso(60) });
        camposAfastamento = [...new Set((afastamentos || []).flatMap((a) => Object.keys(a)))].sort();
        for (const a of afastamentos || []) {
            const tipo = Object.entries(a)
                .filter(([k, v]) => /justific|motivo/i.test(k) && typeof v === "string" && v.trim())
                .map(([k, v]) => `${k}=${String(v).trim()}`)
                .join(" | ");
            contar(afastamentosPorTipo, tipo || "(sem justificativa/motivo)");
        }
    }
    catch (error) {
        afastamentosPorTipo["(erro ao consultar)"] = 1;
        console.warn("[LEVANTAMENTO] afastamentos", error);
    }
    // Batidas dos últimos 14 dias: valores que NÃO são horário (ex.: nome de
    // justificativa no lugar da batida) e campos com cara de justificativa.
    const valoresNaoHorario = {};
    let camposBatida = [];
    const batidas = await apiGet("/IntegracaoExterna/Batidas", token, { dataInicio: iso(-14), dataFim: iso(-1) });
    camposBatida = [...new Set((batidas || []).flatMap((b) => Object.keys(b)))].sort();
    for (const b of batidas || []) {
        for (const [k, v] of Object.entries(b)) {
            if (typeof v !== "string" || !v.trim())
                continue;
            if (!/entrada|saida|justific|afast|folga|observ|ocorr/i.test(k))
                continue;
            if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(v.trim()))
                continue;
            contar(valoresNaoHorario, `${k.replace(/\d+$/, "")}=${v.trim()}`);
        }
    }
    return {
        justificativas: (justificativas || []).map((j) => ({
            nomeAbreviado: j.NomeAbreviado ?? j.nomeAbreviado,
            nomeCompleto: j.NomeCompleto ?? j.nomeCompleto,
            calcularComoFolga: j.CalcularComoFolga ?? j.calcularComoFolga,
            lancarComoHorasFalta: j.LancarComoHorasFalta ?? j.lancarComoHorasFalta,
            descontarDsr: j.DescontarDsr ?? j.descontarDsr,
            ajuste: j.Ajuste ?? j.ajuste,
            usarParaFerias: j.UsarJustificativaParaContagemDeFerias ?? j.usarJustificativaParaContagemDeFerias,
            desativada: j.Desativar ?? j.desativar,
        })),
        camposJustificativa: [...new Set((justificativas || []).flatMap((j) => Object.keys(j)))].sort(),
        afastamentosPorTipo,
        camposAfastamento,
        batidasAnalisadas: (batidas || []).length,
        camposBatida,
        valoresNaoHorario,
    };
});
// Situação do Ponto → justificativa do Secullum (de-para combinado com o DP em
// 28/10/2026). DSR, feriado, presente e falta pendente não vão: o Secullum já
// calcula sozinho ou a situação ainda não é definitiva.
const JUSTIFICATIVA_POR_STATUS = {
    day_off: "FOLGA",
    // 15/12: Abonado → ABONO (justificativa criada pelo DP no Secullum).
    excused: "ABONO",
    absence_confirmed: "FALTA",
    medical_certificate: "AT.MED",
    vacation: "FÉRIAS",
    leave: "AFASTOU",
};
// Compara textos do cartão ponto sem acento nem caixa (FÉRIAS x FERIAS).
const chave = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
// Só dias a partir da entrada no ar: lançamentos anteriores nunca são mexidos.
const INICIO_JUSTIFICATIVAS_SECULLUM = "2026-10-29";
/**
 * Callable: lança FOLGA / FALTA / AT.MED no cartão ponto de um dia e tira a
 * anterior quando o DP corrige a situação.
 * Recebe { data, itens: [{ cpf, status, anterior, grupos }] }: status = situação
 * nova, anterior = a que estava salva no DP, grupos = metades sem horário batido
 * no DP (1 = Entrada1/Saida1, 2 = Entrada2/Saida2).
 * Antes de gravar lê o dia no Secullum: metade já com a mesma justificativa é
 * pulada (repetir é seguro), só sai a justificativa anterior exata e metade com
 * outro conteúdo não é tocada (conflito).
 */
exports.enviarJustificativasSecullum = (0, https_1.onCall)({ region: "southamerica-east1", timeoutSeconds: 120, secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID] }, async (request) => {
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "timekeeping", "edit");
    const p = (request.data ?? {});
    const data = p.data;
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        throw new https_1.HttpsError("invalid-argument", "Informe 'data' no formato YYYY-MM-DD.");
    }
    if (data < INICIO_JUSTIFICATIVAS_SECULLUM) {
        throw new https_1.HttpsError("failed-precondition", "Dias anteriores à integração não são lançados no Secullum.");
    }
    if (!Array.isArray(p.itens) || !p.itens.length || p.itens.length > 300) {
        throw new https_1.HttpsError("invalid-argument", "Lista de funcionários inválida.");
    }
    const token = await getToken();
    const funcs = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    const idPorCpf = new Map();
    const cadastrosPorCpf = new Map();
    (funcs || []).forEach((f) => {
        const c = onlyDigits(f.Cpf);
        idPorCpf.set(c, f.Id);
        cadastrosPorCpf.set(c, (cadastrosPorCpf.get(c) || 0) + 1);
    });
    const lerDia = async () => {
        const batidas = await apiGet("/IntegracaoExterna/Batidas", token, { dataInicio: data, dataFim: data });
        const porFuncionario = new Map();
        (batidas || []).forEach((b) => porFuncionario.set(b.FuncionarioId, b));
        return porFuncionario;
    };
    const texto = (v) => String(v ?? "").trim();
    const metade = (b, g) => [texto(b[`Entrada${g}`]), texto(b[`Saida${g}`])].filter(Boolean);
    const apagarColuna = async (cpf, coluna) => {
        const resp = await fetch(`${BASE_URL}/IntegracaoExterna/CartaoPonto`, {
            method: "DELETE",
            headers: {
                Authorization: `Bearer ${token}`,
                secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
                "Content-Type": "application/json",
                Accept: "application/json",
                "Accept-Language": "pt-BR",
            },
            body: JSON.stringify({ cpf, data, coluna, motivo: "Correção no Ponto do DP (Sistema Macro)" }),
        });
        if (resp.ok)
            return null;
        const raw = await resp.text();
        let corpo = null;
        try {
            corpo = raw ? JSON.parse(raw) : null;
        }
        catch (_e) {
            corpo = null;
        }
        return extractSecullumError(corpo, raw);
    };
    const antes = await lerDia();
    const resultados = [];
    for (const item of p.itens) {
        const cpf = onlyDigits(item.cpf);
        const justificativa = JUSTIFICATIVA_POR_STATUS[String(item.status)];
        const anterior = JUSTIFICATIVA_POR_STATUS[String(item.anterior)];
        const resultado = {
            cpf, enviados: [], removidos: [], jaEstavam: [], conflitos: [], conferido: null,
        };
        resultados.push(resultado);
        const grupos = justificativa ? [...new Set(item.grupos || [])].filter((g) => g === 1 || g === 2) : [];
        if (cpf.length !== 11 || (!grupos.length && !anterior)) {
            resultado.erro = "Dados inválidos para o Secullum.";
            continue;
        }
        // Recontratado: a API de justificativa grava por CPF e pode cair no
        // cadastro demitido (caso Jefferson). Não envia; o DP lança à mão.
        if ((cadastrosPorCpf.get(cpf) || 0) > 1) {
            resultado.outroCadastro = true;
            continue;
        }
        const batida = antes.get(idPorCpf.get(cpf));
        if (!batida) {
            resultado.semRegistro = true;
            continue;
        }
        const vazias = new Set([1, 2].filter((g) => !metade(batida, g).length));
        // Correção: sai a justificativa anterior, só onde a metade tem exatamente
        // ela (horário batido ou outra justificativa ficam como estão).
        if (anterior && anterior !== justificativa) {
            for (const g of [1, 2]) {
                const atual = metade(batida, g);
                if (!atual.length || !atual.every((v) => chave(v) === chave(anterior)))
                    continue;
                for (const coluna of [`Entrada${g}`, `Saida${g}`]) {
                    if (!texto(batida[coluna]))
                        continue;
                    const erro = await apagarColuna(cpf, coluna);
                    if (erro) {
                        resultado.erro = erro;
                        break;
                    }
                }
                if (resultado.erro)
                    break;
                resultado.removidos.push(g);
                vazias.add(g);
            }
            if (resultado.erro)
                continue;
        }
        // Funcionário com uma metade só na escala (Memoria = horário programado):
        // não lança justificativa na metade que ele não trabalha.
        const programados = [1, 2].filter((g) => texto(batida[`MemoriaEntrada${g}`]) || texto(batida[`MemoriaSaida${g}`]));
        const alvo = programados.length ? grupos.filter((g) => programados.includes(g)) : grupos;
        for (const g of alvo) {
            const atual = metade(batida, g);
            if (vazias.has(g)) {
                const res = await apiPost("/IntegracaoExterna/CartaoPonto/Justificativa", token, {
                    cpf, data, grupo: g, justificativa,
                });
                if (!res.ok) {
                    resultado.erro = extractSecullumError(res.data, res.raw);
                    break;
                }
                resultado.enviados.push(g);
            }
            else if (atual.every((v) => chave(v) === chave(justificativa))) {
                resultado.jaEstavam.push(g);
            }
            else {
                resultado.conflitos.push({ grupo: g, valor: atual.join(" / ") });
            }
        }
    }
    // Conferência: relê o dia; a nova tem que aparecer nas metades enviadas e a
    // anterior não pode ter ficado nas metades de onde saiu.
    if (resultados.some((r) => r.enviados.length || r.removidos.length)) {
        const depois = await lerDia();
        for (const r of resultados) {
            if (!r.enviados.length && !r.removidos.length)
                continue;
            const item = p.itens.find((i) => onlyDigits(i.cpf) === r.cpf);
            const justificativa = JUSTIFICATIVA_POR_STATUS[String(item?.status)];
            const anterior = JUSTIFICATIVA_POR_STATUS[String(item?.anterior)];
            const batida = depois.get(idPorCpf.get(r.cpf));
            r.conferido = Boolean(batida &&
                r.enviados.every((g) => metade(batida, g).some((v) => chave(v).includes(chave(justificativa)))) &&
                r.removidos.every((g) => r.enviados.includes(g) ||
                    !metade(batida, g).some((v) => chave(v) === chave(anterior))));
        }
    }
    console.log("[JUSTIFICATIVAS_SECULLUM]", {
        data,
        uid: request.auth?.uid,
        itens: resultados.map((r) => ({ ...r, cpf: `***${r.cpf.slice(-3)}` })),
    });
    return { resultados };
});
const soData = (v) => {
    const m = String(v ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : "";
};
exports.listarAfastamentosSecullum = (0, https_1.onCall)({ region: "southamerica-east1", secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID] }, async (request) => {
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "afastados", "view");
    const p = (request.data ?? {});
    const valida = (d) => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (!valida(p.dataInicio) || !valida(p.dataFim) || p.dataFim < p.dataInicio) {
        throw new https_1.HttpsError("invalid-argument", "Informe dataInicio e dataFim (YYYY-MM-DD).");
    }
    const token = await getToken();
    const [funcs, linhas] = await Promise.all([
        apiGet("/IntegracaoExterna/Funcionarios", token, {}),
        apiGet("/IntegracaoExterna/FuncionariosAfastamentos", token, {
            dataInicio: p.dataInicio, dataFim: p.dataFim,
        }),
    ]);
    const porId = new Map();
    (funcs || []).forEach((f) => porId.set(f.Id, f));
    const afastamentos = (linhas || []).map((linha) => {
        const func = porId.get(pickField(linha, ["FuncionarioId", "IdFuncionario"]));
        const justificativaObj = pickField(linha, ["Justificativa"]);
        const justificativa = pickField(linha, ["JustificativaNome", "NomeJustificativa", "JustificativaNomeAbreviado"])
            ?? (typeof justificativaObj === "object" && justificativaObj
                ? pickField(justificativaObj, ["NomeAbreviado", "NomeCompleto", "Nome"])
                : justificativaObj);
        return {
            cpf: onlyDigits(pickField(linha, ["Cpf", "FuncionarioCpf", "NumeroCpf"]) ?? func?.Cpf),
            nome: String(pickField(linha, ["FuncionarioNome", "Nome"]) ?? func?.Nome ?? ""),
            inicio: soData(pickField(linha, ["Inicio", "DataInicio"])),
            fim: soData(pickField(linha, ["Fim", "DataFim"])),
            justificativa: String(justificativa ?? "").trim(),
            motivo: String(pickField(linha, ["Motivo"]) ?? "").trim(),
        };
    }).filter((a) => a.inicio && a.fim);
    // Nomes dos campos (sem valores) para conferir o formato que o Secullum devolve.
    const campos = [...new Set((linhas || []).flatMap((l) => Object.keys(l)))].sort();
    return { afastamentos, campos };
});
// Lança / apaga / altera um afastamento por período no Secullum a partir da aba
// Afastados (o DP é a fonte da verdade). Justificativas aceitas: as do de-para
// combinado com o DP em 30/10/2026 (INSS, atestado, AFASTOU p/ outros e licenças)
// e FÉRIAS para o gozo cadastrado no módulo Férias.
const JUSTIFICATIVAS_AFASTAMENTO = new Set(["INSS", "AT.MED", "AFASTOU", "FÉRIAS"]);
exports.sincronizarAfastamentoSecullum = (0, https_1.onCall)({ region: "southamerica-east1", timeoutSeconds: 60, secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID] }, async (request) => {
    const p = (request.data ?? {});
    // Férias vêm do módulo Férias (permissão da tela de férias); o resto, da aba Afastados.
    await (0, permissaoDP_1.exigirPermissaoDP)(request, p.justificativa === "FÉRIAS" ? "vacation" : "afastados", "edit");
    const cpf = onlyDigits(p.cpf);
    const data = (d) => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (!["lancar", "apagar", "alterar"].includes(String(p.acao)) || cpf.length !== 11 || !data(p.inicio) || !data(p.fim) || p.fim < p.inicio) {
        throw new https_1.HttpsError("invalid-argument", "Dados do afastamento inválidos.");
    }
    const novoInicio = p.novoInicio || p.inicio;
    if (p.acao === "alterar" && (!data(novoInicio) || !data(p.novoFim) || p.novoFim < novoInicio)) {
        throw new https_1.HttpsError("invalid-argument", "Novo período inválido.");
    }
    const justificativa = String(p.justificativa || "");
    if (!JUSTIFICATIVAS_AFASTAMENTO.has(justificativa)) {
        throw new https_1.HttpsError("invalid-argument", "Justificativa não permitida para afastamento.");
    }
    const token = await getToken();
    const inicio = p.inicio;
    const fim = p.fim;
    // A API grava e lista por CPF, mas recontratado tem mais de um cadastro no
    // Secullum com o mesmo CPF (o antigo fica em "Funcionários Demitidos") e o
    // lançamento pode cair no cadastro demitido (caso Jefferson, 03/11/2026).
    // Cada afastamento listado traz o Nº Folha: só vale o do cadastro ativo.
    const folhaDe = (v) => String(v ?? "").trim();
    const funcs = await apiGet("/IntegracaoExterna/Funcionarios", token, {});
    const cadastros = (funcs || []).filter((f) => onlyDigits(f.Cpf) === cpf);
    const ativos = cadastros.filter((f) => !pickField(f, ["Demissao", "DataDemissao"]));
    if (ativos.length !== 1 || !folhaDe(ativos[0].NumeroFolha)) {
        console.warn("[AFASTAMENTO_SECULLUM] cadastro ativo não identificado", {
            cpf: `***${cpf.slice(-3)}`, cadastros: cadastros.length, ativos: ativos.length,
            campos: [...new Set(cadastros.flatMap((f) => Object.keys(f)))].sort(),
        });
        throw new https_1.HttpsError("failed-precondition", ativos.length > 1 ?
            "Este CPF tem mais de um cadastro ativo no Secullum. Lance o afastamento direto no Secullum, no cadastro certo." :
            "Funcionário não encontrado no Secullum pelo CPF (ou sem Nº Folha). Confira o cadastro no Secullum.");
    }
    const folhaAtiva = folhaDe(ativos[0].NumeroFolha);
    // Afastamentos do CPF (todos os cadastros) que cruzam o período.
    const listar = async (de, ate) => {
        const linhas = await apiGet("/IntegracaoExterna/FuncionariosAfastamentos/Cpf", token, { funcionarioCpf: cpf, dataInicio: de, dataFim: ate });
        return (linhas || []).map((l) => ({
            inicio: soData(pickField(l, ["Inicio", "DataInicio"])),
            fim: soData(pickField(l, ["Fim", "DataFim"])),
            folha: folhaDe(pickField(l, ["NumeroFolha"])),
        })).filter((a) => a.inicio && a.fim);
    };
    const igual = (a, i, f) => a.inicio === i && a.fim === f;
    const doAtivo = (a) => a.folha === folhaAtiva;
    const periodos = (lista) => lista.map((a) => `${a.inicio} a ${a.fim}${doAtivo(a) ? "" : " (em outro cadastro do CPF)"}`).join(", ");
    const outroCadastro = (lista) => {
        if (lista.some((a) => !doAtivo(a))) {
            throw new https_1.HttpsError("failed-precondition", `Este CPF tem afastamento em outro cadastro do Secullum (provavelmente um contrato antigo, em Funcionários Demitidos): ${periodos(lista)}. ` +
                "Ajuste direto no Secullum: o lançamento automático não consegue escolher o cadastro.");
        }
    };
    const lancar = async (i, f) => {
        const existentes = await listar(i, f);
        outroCadastro(existentes);
        if (existentes.some((a) => igual(a, i, f)))
            return; // já está lá
        if (existentes.length) {
            throw new https_1.HttpsError("failed-precondition", `Já existe outro afastamento no Secullum nesse período (${periodos(existentes)}). Confira no Secullum.`);
        }
        // O Secullum exige DataInclusao (data/hora do lançamento, horário de Brasília).
        const agoraSP = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T");
        const res = await apiPost("/IntegracaoExterna/FuncionariosAfastamentos", token, {
            Cpf: cpf, Inicio: `${i}T00:00:00`, Fim: `${f}T00:00:00`, DataInclusao: agoraSP,
            Motivo: String(p.motivo || "").slice(0, 200) || "Lançado pelo Sistema DP",
            JustificativaNome: justificativa,
        });
        if (!res.ok)
            throw new https_1.HttpsError("failed-precondition", extractSecullumError(res.data, res.raw));
        const depois = (await listar(i, f)).filter((a) => igual(a, i, f));
        if (!depois.length) {
            throw new https_1.HttpsError("internal", "O Secullum aceitou, mas o afastamento não apareceu na conferência. Confira no Secullum.");
        }
        if (!depois.some(doAtivo)) {
            // Caiu no cadastro antigo do CPF: desfaz (era o único afastamento do CPF
            // nesse período, conferido antes do POST) e avisa.
            console.warn("[AFASTAMENTO_SECULLUM] gravado em outro cadastro do CPF", {
                cpf: `***${cpf.slice(-3)}`, folhas: depois.map((a) => a.folha), i, f,
            });
            let desfeito = false;
            try {
                await apagarNoSecullum(i, f);
                desfeito = !(await listar(i, f)).some((a) => igual(a, i, f));
            }
            catch (e) {
                console.error("[AFASTAMENTO_SECULLUM] falha ao desfazer", e);
            }
            throw new https_1.HttpsError("failed-precondition", "O Secullum gravou o afastamento em outro cadastro deste CPF (contrato antigo, em Funcionários Demitidos). " +
                (desfeito ? "O lançamento foi desfeito. " : "NÃO foi possível desfazer: exclua lá em Funcionários Demitidos. ") +
                "Lance direto no Secullum, no cadastro ativo.");
        }
    };
    // DELETE da API: por CPF + período (não escolhe o cadastro).
    const apagarNoSecullum = async (i, f) => {
        const resp = await fetch(`${BASE_URL}/IntegracaoExterna/FuncionariosAfastamentos/Cpf?${new URLSearchParams({ funcionarioCpf: cpf, dataInicio: i, dataFim: f })}`, {
            method: "DELETE",
            headers: {
                Authorization: `Bearer ${token}`,
                secullumidbancoselecionado: SECULLUM_BANK_ID.value(),
                Accept: "application/json",
                "Accept-Language": "pt-BR",
            },
        });
        if (!resp.ok) {
            const raw = await resp.text();
            let corpo = null;
            try {
                corpo = raw ? JSON.parse(raw) : null;
            }
            catch (_e) {
                corpo = null;
            }
            throw new https_1.HttpsError("failed-precondition", extractSecullumError(corpo, raw));
        }
    };
    // Só apaga quando, no período, existe exatamente o afastamento esperado e no
    // cadastro ativo: o DELETE é por CPF + período e levaria junto outro que
    // estivesse ali (inclusive de outro cadastro do mesmo CPF).
    const apagar = async () => {
        const existentes = await listar(inicio, fim);
        if (!existentes.length)
            return; // já não está lá
        outroCadastro(existentes);
        if (existentes.length !== 1 || !igual(existentes[0], inicio, fim)) {
            throw new https_1.HttpsError("failed-precondition", `No Secullum o período não bate com o do DP (${periodos(existentes)}). Ajuste no Secullum.`);
        }
        await apagarNoSecullum(inicio, fim);
        if ((await listar(inicio, fim)).some((a) => igual(a, inicio, fim))) {
            throw new https_1.HttpsError("internal", "O Secullum não apagou o afastamento. Confira no Secullum.");
        }
    };
    if (p.acao === "lancar")
        await lancar(inicio, fim);
    if (p.acao === "apagar")
        await apagar();
    if (p.acao === "alterar") {
        // A API não altera: apaga o período antigo e lança o novo.
        await apagar();
        await lancar(novoInicio, p.novoFim);
    }
    console.log("[AFASTAMENTO_SECULLUM]", { acao: p.acao, cpf: `***${cpf.slice(-3)}`, inicio, fim, novoInicio: p.novoInicio, novoFim: p.novoFim, justificativa, uid: request.auth?.uid });
    return { ok: true };
});
// SÓ LEITURA (16/12/2026): aba Jornada. Devolve os horários cadastrados no
// Secullum e em qual deles cada funcionário não demitido está.
exports.listarHorariosSecullum = (0, https_1.onCall)({ region: "southamerica-east1", timeoutSeconds: 60, secrets: [SECULLUM_USERNAME, SECULLUM_PASSWORD, SECULLUM_BANK_ID] }, async (request) => {
    await (0, permissaoDP_1.exigirPermissaoDP)(request, "workJourney", "view");
    const token = await getToken();
    const [horarios, funcs] = await Promise.all([
        apiGet("/IntegracaoExterna/Horarios", token, {}),
        apiGet("/IntegracaoExterna/Funcionarios", token, {}),
    ]);
    const numeroPorId = new Map();
    (horarios || []).forEach((h) => {
        const id = pickField(h, ["Id"]);
        if (id !== undefined)
            numeroPorId.set(String(id), String(pickField(h, ["Numero"]) ?? ""));
    });
    return {
        // Horário não tem dado pessoal: vai inteiro, a tela mostra o que reconhecer.
        horarios: (horarios || []).map((h) => ({
            numero: String(pickField(h, ["Numero"]) ?? ""),
            descricao: String(pickField(h, ["Descricao", "Nome"]) ?? ""),
            detalhes: JSON.stringify(h),
        })),
        funcionarios: (funcs || [])
            .filter((f) => !pickField(f, ["Demissao"]))
            .map((f) => {
            const obj = pickField(f, ["Horario"]);
            const horario = obj && typeof obj === "object" ? obj : {};
            return {
                cpf: onlyDigits(f.Cpf),
                nome: String(f.Nome ?? ""),
                horario: String(pickField(f, ["HorarioNumero", "NumeroHorario"])
                    ?? pickField(horario, ["Numero"])
                    ?? numeroPorId.get(String(pickField(f, ["HorarioId"]) ?? ""))
                    ?? ""),
            };
        }),
        // Só nomes de campos, para conferir o formato que o Secullum devolve.
        camposFuncionario: [...new Set((funcs || []).flatMap((f) => Object.keys(f)))].sort(),
    };
});
//# sourceMappingURL=index.js.map