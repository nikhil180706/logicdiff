import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LogicDiff — AI-Native Digital Hardware IDE',
    short_name: 'LogicDiff',
    description:
      'Deterministic 4-state digital logic simulator, 8-bit CPU workbench, and verified visual circuit diff IDE.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F7F7F5',
    theme_color: '#0F766E',
    orientation: 'any',
    categories: ['developer', 'education', 'utilities'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
