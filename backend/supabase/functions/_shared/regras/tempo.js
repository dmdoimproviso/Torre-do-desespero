export const MODOS_PADRAO = {
    combate_rapido: { id: "combate_rapido", sPorTurno: 6, minS: 3, maxS: 10 },
    combate_longo: { id: "combate_longo", sPorTurno: 60, minS: 30, maxS: 600 },
    interacao: { id: "interacao", sPorTurno: 300, minS: 60, maxS: 3600 },
    exploracao: { id: "exploracao", sPorTurno: 600, minS: 60, maxS: 3600 },
    viagem: { id: "viagem", sPorTurno: 3600, minS: 900, maxS: 86400 },
    descanso: { id: "descanso", sPorTurno: 3600, minS: 3600, maxS: 86400 },
};
/** Troca de modo (ou de valor) em tempo real; respeita a faixa permitida. */
export function definirModo(r, modo, sPorTurno = modo.sPorTurno) {
    if (sPorTurno < modo.minS || sPorTurno > modo.maxS) {
        throw new Error(`Tempo por turno fora da faixa de ${modo.id}: ${modo.minS} a ${modo.maxS} s.`);
    }
    return { ...r, modo: modo.id, sPorTurno };
}
/** O tempo avança no fim de cada turno da cena (em combate, no fim da rodada). */
export function avancarTurno(r, turnos = 1) {
    return { ...r, relogioS: r.relogioS + r.sPorTurno * turnos };
}
export function avancar(r, segundos) {
    return { ...r, relogioS: r.relogioS + segundos };
}
export function periodoDoDia(relogioS) {
    const hora = Math.floor((relogioS % 86400) / 3600);
    if (hora < 6)
        return "madrugada";
    if (hora < 12)
        return "manha";
    if (hora < 18)
        return "tarde";
    return "noite";
}
/** Índice do dia, com virada no horário de amanhecer (padrão 06:00). */
export function indiceDoDia(relogioS, amanhecerH = 6) {
    return Math.floor((relogioS - amanhecerH * 3600) / 86400);
}
export const cruzouAmanhecer = (antes, depois, amanhecerH = 6) => indiceDoDia(depois, amanhecerH) > indiceDoDia(antes, amanhecerH);
/**
 * O que o cliente recebe. Com tempo oculto, o servidor NÃO envia a hora:
 * a decisão é tomada aqui, no servidor, e nunca no cliente.
 */
export function visaoDoRelogio(r, papel, idUsuario) {
    if (papel === "mestre")
        return { exato: { relogioS: r.relogioS, sPorTurno: r.sPorTurno, modo: r.modo }, periodo: periodoDoDia(r.relogioS) };
    const privilegiado = r.visivelPara.includes(idUsuario);
    if (r.visibilidade === "visivel" || privilegiado) {
        return { exato: { relogioS: r.relogioS, sPorTurno: r.sPorTurno, modo: r.modo }, periodo: periodoDoDia(r.relogioS) };
    }
    if (r.visibilidade === "aproximada")
        return { periodo: periodoDoDia(r.relogioS) };
    return {};
}
