import { columns } from './workbook.js'

export const sample = {
  Exercises: [
    columns.Exercises,
    ['E1', 'Triangle passing', 'Volleyball', 'Form a triangle with one player at each cone. Pass clockwise, then follow your pass to the next cone. Reverse direction halfway through.', 'Passing', '', '3–6', 'Half a court', 'Karlin, Hostivar', '10 per player'],
    ['E2', 'Partner setting', 'Volleyball', 'Stand three metres apart. Set to your partner above forehead height. Take a step back after every five clean sets.', 'Setting', '', '2', 'Half a court', 'Karlin, Hostivar', '3 × 8 per pair'],
    ['E3', 'Squat to press', 'Workout', 'Hold the weights at shoulder height. Squat, stand, and press overhead in one smooth movement.', 'Legs, Arms, Core', 'Dumbbells'],
    ['E4', 'Six-on-six wash', 'Volleyball', 'Start with a serve. The team that wins the rally must also win the next free ball to score a point.', 'Passing, Digging', '', '12', 'Whole court', 'Karlin, Hostivar', 'First to 7'],
    ['E5', 'Lateral shuffle', 'Warmup', 'Stay low and shuffle from sideline to sideline. Keep your hips square and avoid crossing your feet.', 'Stamina, Legs', '', '', 'Half a court', '', '2 × 20 seconds'],
    ['E6', 'Dig and recover', 'Volleyball', 'A feeder alternates deep and short balls. Dig to the target and return to base before the next ball.', 'Digging', '', '4–8', 'Half a court', 'Hostivar', '8 per player'],
  ],
  Practices: [
    columns.Practices,
    ['P1', 'Serve receive and transition', '', 'Start with a dynamic warm-up. Rotate servers between rounds.'],
    ['P2', 'Ball control fundamentals', '2026-06-18 18:30', 'The second round was more consistent. Give pairs more room next time.'],
    ['P3', 'Footwork circuit', '2026-06-11 19:00', 'Work for 40 seconds at each station. Rest for 20 seconds between stations.'],
  ],
  'Practice Exercises': [
    columns['Practice Exercises'],
    ['A1', 'P1', 'E5', 1], ['A2', 'P1', 'E6', 2], ['A3', 'P1', 'E4', 3],
    ['B1', 'P2', 'E1', 1], ['B2', 'P2', 'E2', 2], ['B3', 'P2', 'E1', 3],
    ['C1', 'P3', 'E5', 1], ['C2', 'P3', 'E3', 2],
  ],
}
