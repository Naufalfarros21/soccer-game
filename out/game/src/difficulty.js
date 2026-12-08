// Difficulty levels for Lapangan Senja. Each level genuinely retunes the AI:
// how fast the AI players run, how much error the keeper's dive prediction
// and the AI's shots carry. Santai is a relaxed kickabout, Seru is the
// balanced match, Sengit is a fast, sharp opponent.

export const DIFFICULTIES = [
  {
    id: 'santai',
    label: 'Santai',
    hint: 'AI pelan, kiper sering salah tebak',
    aiSpeed: 0.82,
    keeperError: 1.5,
    shotError: 1.35,
  },
  {
    id: 'seru',
    label: 'Seru',
    hint: 'AI seimbang, pertandingan ketat',
    aiSpeed: 1.0,
    keeperError: 1.0,
    shotError: 1.0,
  },
  {
    id: 'sengit',
    label: 'Sengit',
    hint: 'AI cepat, kiper susah ditaklukkan',
    aiSpeed: 1.12,
    keeperError: 0.65,
    shotError: 0.65,
  },
];

/** The localStorage key the chosen difficulty is remembered under. */
export const DIFFICULTY_KEY = 'lapangan-senja.difficulty';

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
}
