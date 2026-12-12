/** The two shades of each apricorn */
const APRICORN_COLORS: Record<string, readonly [string, string]> = {
  'red-apricorn': ['#c84604', '#f07a04'],
  'blue-apricorn': ['#3a89ab', '#59a7c5'],
  'yellow-apricorn': ['#ba8336', '#e6c14a'],
  'green-apricorn': ['#3f8f4f', '#8ed35a'],
  'pink-apricorn': ['#c8558a', '#f08ab8'],
  'white-apricorn': ['#b8c2d0', '#f4f7fb'],
  'black-apricorn': ['#23262f', '#4a4f60'],
};

export function apricornColors(itemId: string): readonly [string, string] {
  return APRICORN_COLORS[itemId] ?? APRICORN_COLORS['red-apricorn'];
}
