const LEAVES = [
  'M32 22C29 14 24 11 20 9C23 15 27 19 32 22Z',
  'M32 22C31 13 33 8 32 4C35 9 36 15 32 22Z',
  'M32 22C35 14 40 11 44 9C41 15 37 19 32 22Z'
]
const BODY = 'M21 24Q32 18 43 24L35 57Q32 61 29 57Z'
const STRIPES = ['M25 31h6', 'M33 40h5', 'M28 48h4']

export const logoMarkup = (size = 24) => `
  <svg class="logo" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
    <g class="logo__leaves" fill="var(--leaf)">${LEAVES.map((d) => `<path d="${d}"/>`).join('')}</g>
    <path d="${BODY}" fill="var(--carrot)"/>
    <g stroke="var(--carrot-dark)" stroke-width="2" stroke-linecap="round">${STRIPES.map((d) => `<path d="${d}"/>`).join('')}</g>
  </svg>`
