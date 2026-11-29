/**
 * @file repositorioCuestionario.test.ts
 * @proyecto most.
 * @descripcion Prueba de la subida del perfil (UC-01, D-15): las filas que devuelve el servidor se
 *   guardan en el teléfono al momento, para que «Crear meta» no vuelva a pedir la encuesta.
 * @autor Allan Sebastian Zepeda Fragoso (con Claude Code)
 * @fecha 2026-11-28
 * @version 1.0.0
 * @historial 1.0.0 (2026-11-28): creación.
 */

import { pedirApi } from '@/comun/datos/clienteApi';
import { guardarFilas } from '@/comun/datos/database';

import { subirPerfil, type FilaRespuestas } from '../repositorioCuestionario';

jest.mock('@/comun/datos/clienteApi', () => ({ pedirApi: jest.fn() }));
jest.mock('@/comun/datos/database', () => ({
  getDb: jest.fn(async () => ({})),
  guardarFilas: jest.fn(async () => undefined),
}));

// ===== Datos de prueba =====

const AJUSTES = {
  user_id: 'u1',
  presupuesto_min: 15,
  estilo_notificaciones: 'recordatorio_suave' as const,
  estrategias: ['tiempo'],
  segundo_aviso: false,
};
const RESPUESTAS = {
  user_id: 'u1',
  respuestas: {},
  version_formulario: 3,
} as unknown as FilaRespuestas;

// ===== Pruebas =====

describe('subirPerfil (D-15)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('guarda en el teléfono el perfil y los ajustes que devuelve el servidor', async () => {
    const filaAjustes = { ...AJUSTES, updated_at: '2026-11-28T10:00:00Z' };
    const filaRespuestas = { ...RESPUESTAS, id: 'r1', updated_at: '2026-11-28T10:00:00Z' };
    (pedirApi as jest.Mock).mockResolvedValue({
      resultados: [{ filas: [filaAjustes] }, { filas: [filaRespuestas] }],
    });

    await subirPerfil(AJUSTES, RESPUESTAS);

    expect(pedirApi).toHaveBeenCalledWith(
      '/sync/lote',
      expect.objectContaining({ metodo: 'POST' }),
    );
    expect(guardarFilas).toHaveBeenCalledWith({}, 'user_settings', [filaAjustes]);
    expect(guardarFilas).toHaveBeenCalledWith({}, 'onboarding_answers', [filaRespuestas]);
  });

  it('si el servidor no lo guarda, no escribe nada en el teléfono', async () => {
    (pedirApi as jest.Mock).mockRejectedValue(new Error('sin red'));

    await expect(subirPerfil(AJUSTES, RESPUESTAS)).rejects.toThrow('sin red');
    expect(guardarFilas).not.toHaveBeenCalled();
  });
});
