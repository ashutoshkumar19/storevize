export type UiLibraryId =
  | 'antd'
  | 'bootstrap'
  | 'chakra'
  | 'daisyui'
  | 'heroui'
  | 'mantine'
  | 'mui'
  | 'native'
  | 'shadcn';

export interface UiLibraryDefinition {
  id: UiLibraryId;
  name: string;
  version: string;
  badge: string;
  summary: string;
  characteristics: string[];
  previewRadius: string;
  previewBorder: string;
  previewShadow: string;
  accentSample: string;
}

const RAW_UI_LIBRARIES: UiLibraryDefinition[] = [
  {
    id: 'antd',
    name: 'Ant Design',
    version: '5.24',
    badge: 'Enterprise',
    summary: 'Crisp 6px enterprise geometry, hairline 1px cards, tactile bottom drop-shadow buttons, and 2px focus halos.',
    characteristics: ['6px crisp radius', 'Ant primary shadow', 'Compact 36px inputs', 'Hairline bordered cards'],
    previewRadius: '6px',
    previewBorder: '1px solid #d9d9d9',
    previewShadow: '0 2px 0 rgba(5, 145, 255, 0.14)',
    accentSample: '#1677FF',
  },
  {
    id: 'bootstrap',
    name: 'Bootstrap',
    version: '5.3',
    badge: 'Classic Grid',
    summary: 'Iconic 0.375rem form-control geometry, translucent 4px focus glow, classic card headers, and solid/outline buttons.',
    characteristics: ['0.375rem radii', '4px translucent focus ring', 'Classic .card surfaces', 'High-clarity form controls'],
    previewRadius: '6px',
    previewBorder: '1px solid #ced4da',
    previewShadow: '0 0 0 0.2rem rgba(13, 110, 253, 0.2)',
    accentSample: '#0D6EFD',
  },
  {
    id: 'chakra',
    name: 'Chakra UI',
    version: '3.15',
    badge: 'Accessible',
    summary: 'Breathable spacing, accessible 2px offset focus rings, soft elevated cards, and bold medium-weight controls.',
    characteristics: ['8px soft radius', '2px offset focus ring', 'Breathable padding', 'Accessible contrast'],
    previewRadius: '8px',
    previewBorder: '1px solid #cbd5e1',
    previewShadow: '0 2px 6px rgba(15, 23, 42, 0.08)',
    accentSample: '#319795',
  },
  {
    id: 'daisyui',
    name: 'DaisyUI',
    version: '5.0',
    badge: 'Expressive',
    summary: 'Expressive 14px rounded controls, confident 2px card borders, spring press feedback, and joined quantity steppers.',
    characteristics: ['14px expressive radii', '2px bold borders', 'Spring active press', 'Joined stepper controls'],
    previewRadius: '14px',
    previewBorder: '2px solid currentColor',
    previewShadow: '0 4px 0 rgba(0, 0, 0, 0.08)',
    accentSample: '#570DF8',
  },
  {
    id: 'native',
    name: 'StoreVize Native (Theme Default)',
    version: '1.0',
    badge: 'Default',
    summary: 'Uses the selected theme’s native editorial, gallery, technical, or luxury visual language without overrides.',
    characteristics: ['Theme-native radii', 'Theme-native cards', 'Zero override layer', '100 unique presets'],
    previewRadius: '4px',
    previewBorder: '1px solid #d6d3d1',
    previewShadow: 'none',
    accentSample: '#1466D6',
  },
  {
    id: 'heroui',
    name: 'HeroUI',
    version: '2.7',
    badge: 'Modern Glass',
    summary: 'Sleek 12px–14px radii, translucent frosted-glass sticky headers & drawers, soft filled inputs, and spring buttons.',
    characteristics: ['12px–14px radii', 'Backdrop-blur glass', 'Soft filled inputs', 'Tactile spring press'],
    previewRadius: '12px',
    previewBorder: '1px solid rgba(148, 163, 184, 0.25)',
    previewShadow: '0 10px 24px -6px rgba(15, 23, 42, 0.14)',
    accentSample: '#006FEE',
  },
  {
    id: 'mantine',
    name: 'Mantine',
    version: '7.17',
    badge: 'Precision UI',
    summary: 'European SaaS precision with crisp 4px–8px radii, refined Paper shadows, sharp 2px focus outlines, and tight density.',
    characteristics: ['4px–8px precision radii', 'Refined Paper shadows', '2px crisp outlines', 'Balanced control density'],
    previewRadius: '6px',
    previewBorder: '1px solid #dee2e6',
    previewShadow: '0 1px 3px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)',
    accentSample: '#228BE6',
  },
  {
    id: 'mui',
    name: 'Material UI (M3)',
    version: '6.4',
    badge: 'Material 3',
    summary: 'Material Design 3 pill buttons, layered elevation-2/4 Paper surfaces, tonal chips, and outlined TextField controls.',
    characteristics: ['M3 pill buttons', 'Elevation-2/4 Paper', 'Outlined TextFields', 'Tonal status chips'],
    previewRadius: '9999px',
    previewBorder: '1px solid rgba(0, 0, 0, 0.12)',
    previewShadow: '0 3px 1px -2px rgba(0,0,0,.2), 0 2px 2px rgba(0,0,0,.14)',
    accentSample: '#1976D2',
  },
  {
    id: 'shadcn',
    name: 'shadcn/ui',
    version: 'Radix + TW4',
    badge: 'Minimalist',
    summary: 'Razor-sharp 6px radii, ultra-crisp 1px muted borders, whisper-light shadows, and ring-offset keyboard focus states.',
    characteristics: ['6px sharp radii', 'Hairline 1px borders', 'Whisper shadow-xs', 'Ring + offset focus'],
    previewRadius: '6px',
    previewBorder: '1px solid #e4e4e7',
    previewShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
    accentSample: '#18181B',
  },
];

export const UI_LIBRARIES: UiLibraryDefinition[] = [...RAW_UI_LIBRARIES].sort((a, b) =>
  a.name.localeCompare(b.name),
);

export const UI_LIBRARY_MAP: Record<UiLibraryId, UiLibraryDefinition> = Object.fromEntries(
  UI_LIBRARIES.map((lib) => [lib.id, lib]),
) as Record<UiLibraryId, UiLibraryDefinition>;

export const VALID_UI_LIBRARY_IDS: UiLibraryId[] = UI_LIBRARIES.map((lib) => lib.id);

export function isValidUiLibraryId(value: unknown): value is UiLibraryId {
  return typeof value === 'string' && VALID_UI_LIBRARY_IDS.includes(value as UiLibraryId);
}
