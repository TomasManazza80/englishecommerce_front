import recaudacionFinalService from './recaudacionFinalService.js';

let intervalId = null;
let lastExecutedDate = null;

/**
 * Servicio de cierre de caja automático programado a las 11 de la noche (23:00 hs).
 * Utiliza zona horaria de Argentina (America/Argentina/Buenos_Aires).
 */
export function iniciarProgramadorCierre() {
    if (intervalId) {
        clearInterval(intervalId);
    }

    console.log("⏰ [PROGRAMADOR_CIERRE] Servicio iniciado. Cierre diario configurado para las 23:00 hs (11:00 PM).");

    // Revisar cada 30 segundos
    intervalId = setInterval(async () => {
        try {
            const now = new Date();
            
            // Obtener fecha y hora en formato Argentina
            const horaActual = now.toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
                timeZone: 'America/Argentina/Buenos_Aires'
            });

            const fechaActual = now.toLocaleDateString('es-AR', {
                timeZone: 'America/Argentina/Buenos_Aires'
            });

            const [horas, minutos] = horaActual.split(':').map(Number);

            // Se ejecuta a las 23:00 hs (11 de la noche)
            if (horas === 23 && minutos === 0) {
                if (lastExecutedDate !== fechaActual) {
                    lastExecutedDate = fechaActual;
                    console.log(`🚀 [PROGRAMADOR_CIERRE] Son las 23:00 hs del ${fechaActual}. Ejecutando cierre de caja diario automático...`);
                    
                    const resultado = await recaudacionFinalService.ejecutarCierreDiarioAutomatico();
                    console.log("✅ [PROGRAMADOR_CIERRE] Resultado del cierre automático:", resultado);
                }
            }
        } catch (error) {
            console.error("❌ [PROGRAMADOR_CIERRE] Error en verificación de horario:", error);
        }
    }, 30000); // 30 segundos
}

export function detenerProgramadorCierre() {
    if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
        console.log("🛑 [PROGRAMADOR_CIERRE] Servicio de cierre automático detenido.");
    }
}

export default {
    iniciarProgramadorCierre,
    detenerProgramadorCierre
};
