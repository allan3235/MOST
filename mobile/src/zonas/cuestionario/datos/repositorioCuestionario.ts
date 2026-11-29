/**
 * @file repositorioCuestionario.ts
 * @proyecto most.
 * @descripcion Capa de datos de la encuesta inicial (UC-01): sube el perfil y los ajustes que salen
 *   de él al servidor en un solo lote y guarda en el teléfono las filas que devuelve el servidor.
 * @autor Allan Sebastian Zepeda Fragoso (con Claude Code)
 * @fecha 2026-11-24
 * @version 1.1.0
 * @historial 1.0.0 (2026-11-24): creación (la encuesta ya no genera un plan).
 *   1.1.0 (2026-11-28): la copia local se guarda al subir, sin esperar la sincronización (la
 *   encuesta ya no se pide dos veces con la cuenta recién creada).
 */

import { pedirApi } from '@/comun/datos/clienteApi';
import { getDb, guardarFilas } from '@/comun/datos/database';
import type { Perfil } from '@/comun/modelo/esquemas/onboarding';

// ===== Tipos =====

/** Fila de `user_settings` que sale del perfil (las horas de cada momento no se tocan). */
export type FilaAjustesPerfil = {
  user_id: string;
  presupuesto_min: number;
  estilo_notificaciones: Perfil['acompanamiento'];
  estrategias: string[];
  segundo_aviso: boolean;
};

/** Fila de `onboarding_answers`. */
export type FilaRespuestas = {
  user_id: string;
  respuestas: Perfil;
  version_formulario: number;
};

/** Respuesta de POST /sync/lote: un resultado por operación, en el mismo orden. */
type RespuestaLote = {
  resultados: { filas?: Record<string, unknown>[] }[];
};

// ===== Principal =====

/**
 * Sube ajustes y respuestas en un lote (o se guardan los dos o ninguno). Usa upsert por usuario:
 * repetir la encuesta reemplaza la anterior sin duplicar. Las filas que devuelve el servidor (ya
 * con su id) se guardan en el teléfono, así «Crear meta» encuentra el perfil enseguida.
 * @param ajustes Fila de ajustes.
 * @param respuestas Fila de respuestas.
 */
export async function subirPerfil(
  ajustes: FilaAjustesPerfil,
  respuestas: FilaRespuestas,
): Promise<void> {
  const operaciones = [
    { operacion: 'upsert', tabla: 'user_settings', filas: [ajustes], enConflicto: ['user_id'] },
    {
      operacion: 'upsert',
      tabla: 'onboarding_answers',
      filas: [respuestas],
      enConflicto: ['user_id'],
    },
  ];
  const { resultados } = await pedirApi<RespuestaLote>('/sync/lote', {
    metodo: 'POST',
    cuerpo: { operaciones },
  });
  const db = await getDb();
  await guardarFilas(db, 'user_settings', resultados[0]?.filas ?? []);
  await guardarFilas(db, 'onboarding_answers', resultados[1]?.filas ?? []);
}
