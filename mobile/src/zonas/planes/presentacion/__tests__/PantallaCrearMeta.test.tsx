/**
 * @file PantallaCrearMeta.test.tsx
 * @proyecto most.
 * @descripcion Pruebas de «Crear meta» (RF-03): CP-01 descompone «Leer 20 minutos al día» en una
 *   lista ordenada y guarda la secuencia empezando en el paso 1; CP-02 con la meta vacía no pide
 *   micro-pasos, resalta el campo con un mensaje neutro y conserva lo capturado.
 * @autor Allan Sebastian Zepeda Fragoso (con Claude Code)
 * @fecha 2026-11-23
 * @version 1.2.0
 * @historial 1.0.0 (2026-11-23): creación.
 *   1.1.0 (2026-11-24): UC-01, sin perfil de la encuesta se invita a responderla; hora del perfil.
 *   1.2.0 (2026-11-24): primer hábito al terminar la encuesta y «Lo hago después».
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import { crearHabito } from '@/zonas/habitos/logica/servicioHabitos';
import { leerGlobalesFormulario } from '@/zonas/planes/logica/servicioPlanes';
import { descomponerMeta } from '@/zonas/planes/logica/servicioMetas';
import { ESPERA_TOQUE_MS } from '@/comun/presentacion/candado';
import { es } from '@/comun/i18n/es';
import { navegar } from '@/comun/presentacion/navegar';

import { PantallaCrearMeta } from '@/zonas/planes/presentacion/PantallaCrearMeta';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (efecto: () => void | (() => void)) => useEffect(efecto, [efecto]),
    useLocalSearchParams: jest.fn(() => ({})),
  };
});
const mockPrepararPara = jest.fn();
jest.mock('@/zonas/cuestionario/logica/onboarding-store', () => ({
  useOnboardingStore: { getState: () => ({ prepararPara: mockPrepararPara }) },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/comun/presentacion/ui/back-button', () => ({ BackButton: () => null }));
jest.mock('@/zonas/habitos/logica/servicioHabitos', () => ({ crearHabito: jest.fn() }));
jest.mock('@/zonas/planes/logica/servicioMetas', () => ({ descomponerMeta: jest.fn() }));
jest.mock('@/zonas/cuenta/logica/servicioAjustes', () => ({
  leerAjustesLocales: jest.fn(async () => ({
    horaManana: '08:00',
    horas: { manana: '08:00', mediodia: '13:00', tarde: '17:00', noche: '20:30' },
  })),
}));
// Perfil de la encuesta (UC-01): por defecto, quien prefiere la noche.
jest.mock('@/zonas/planes/logica/servicioPlanes', () => ({
  leerGlobalesFormulario: jest.fn(async () => ({
    tiempo: '10_20',
    disponibilidad: [['noche'], ['noche'], ['noche'], ['noche'], ['noche'], ['noche'], ['noche']],
    obstaculos: ['poco_tiempo'],
    acompanamiento: 'recordatorio_suave',
  })),
}));
jest.mock('@/zonas/cuenta/presentacion/session-context', () => ({
  useSession: () => ({ session: { user: { id: 'u1' } } }),
}));
jest.mock('@/comun/presentacion/navegar', () => ({
  navegar: { back: jest.fn(), push: jest.fn() },
}));

// ===== Datos de prueba =====

const META = 'Leer 20 minutos al día';

const PROPUESTA = {
  categoria: 'trabajo' as const,
  titulo: META,
  descripcion: '',
  micro_pasos: [1, 2, 3].map((orden) => ({
    orden,
    titulo: `Abrir el libro y leer ${orden * 5} min`,
    descripcion: '',
    duracion_min: orden * 5,
    duracion_reducida_min: 2,
    dias_semana: [1, 2, 3, 4, 5, 6, 7],
  })),
};

const t = es.crearMeta;
const PALABRAS_DE_CULPA = /fallaste|fracaso|error tuyo|perdiste/i;

const pedir = descomponerMeta as jest.MockedFunction<typeof descomponerMeta>;
const guardar = crearHabito as jest.MockedFunction<typeof crearHabito>;

// ===== Pruebas =====

describe('PantallaCrearMeta', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('CP-01: descompone la meta en una lista ordenada y guarda la secuencia desde el paso 1', async () => {
    pedir.mockResolvedValue({ ok: true, propuesta: PROPUESTA });
    await render(<PantallaCrearMeta />);

    await fireEvent.changeText(screen.getByLabelText(t.campo), META);
    await fireEvent.press(screen.getByText(es.onboarding.formulario.areas.trabajo));
    await fireEvent.press(screen.getByText(t.descomponer));

    expect(pedir).toHaveBeenCalledWith(META, 'trabajo');
    const titulos = screen.getAllByText(/Abrir el libro y leer/).map((n) => n.props.children);
    expect(titulos).toEqual([
      'Abrir el libro y leer 5 min',
      'Abrir el libro y leer 10 min',
      'Abrir el libro y leer 15 min',
    ]);

    await act(async () => {
      jest.advanceTimersByTime(ESPERA_TOQUE_MS);
    });
    await fireEvent.press(screen.getByText(t.usar));

    // El hábito arranca con el primer micro-paso y guarda toda la secuencia.
    expect(guardar).toHaveBeenCalledTimes(1);
    const [, datos, pasos] = guardar.mock.calls[0] ?? [];
    expect(datos?.nombre).toBe('Abrir el libro y leer 5 min');
    // El recordatorio cae en el momento del perfil (noche), no en una hora fija.
    expect(datos?.hora).toBe('20:30');
    expect(pasos).toHaveLength(3);
  });

  it('CP-02: con la meta vacía no pide micro-pasos, avisa con tono neutro y conserva lo capturado', async () => {
    await render(<PantallaCrearMeta />);

    await fireEvent.press(screen.getByText(es.onboarding.formulario.areas.trabajo));
    await fireEvent.changeText(screen.getByLabelText(t.campo), '   ');
    await fireEvent.press(screen.getByText(t.descomponer));

    expect(pedir).not.toHaveBeenCalled();
    expect(guardar).not.toHaveBeenCalled();
    expect(screen.getByText(t.errores.vacia)).toBeTruthy();
    expect(t.errores.vacia).not.toMatch(PALABRAS_DE_CULPA);
    // Sigue en el formulario con el área elegida (no se borra lo capturado).
    expect(screen.getByText(t.descomponer)).toBeTruthy();
    const [pastilla] = screen.getAllByLabelText(es.onboarding.formulario.areas.trabajo);
    expect(pastilla).toBeSelected();
  });

  it('UC-01: sin el perfil de la encuesta no se generan micro-pasos y se invita a responderla', async () => {
    (leerGlobalesFormulario as jest.Mock).mockResolvedValueOnce(null);
    await render(<PantallaCrearMeta />);
    await act(async () => {});

    expect(screen.getByText(t.sinPerfilTitulo)).toBeTruthy();
    expect(screen.queryByText(t.descomponer)).toBeNull();
    await fireEvent.press(screen.getByText(t.sinPerfilBoton));
    // Abre la encuesta del perfil (5 preguntas) encima; al terminar vuelve aquí.
    expect(mockPrepararPara).toHaveBeenCalledWith('u1');
    expect(navegar.push).toHaveBeenCalledWith({
      pathname: '/plan-nuevo/[paso]',
      params: { paso: '1' },
    });
    expect(pedir).not.toHaveBeenCalled();
  });

  it('UC-01 → UC-02: recién hecha la encuesta invita a su primer hábito y deja dejarlo para después', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ primera: '1' });
    await render(<PantallaCrearMeta />);
    await act(async () => {});

    expect(screen.getByText(t.primeraTitulo)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.despues));
    expect(navegar.back).toHaveBeenCalled();
    expect(pedir).not.toHaveBeenCalled();
  });

  it('D-15: recién hecha la encuesta no la vuelve a pedir aunque el teléfono aún no tenga la copia', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ primera: '1' });
    (leerGlobalesFormulario as jest.Mock).mockResolvedValueOnce(null);
    await render(<PantallaCrearMeta />);
    await act(async () => {});

    expect(screen.queryByText(t.sinPerfilTitulo)).toBeNull();
    expect(screen.getByText(t.primeraTitulo)).toBeTruthy();
    expect(screen.getByText(t.descomponer)).toBeTruthy();
  });
});
