// Safe to import from client components (no server-only code here).

export const TEMPLATES = [
  {
    id: 'classic',
    labelKey: 'template.classic.label',
    descriptionKey: 'template.classic.description',
    color: '#2563eb',
  },
  {
    id: 'bold',
    labelKey: 'template.bold.label',
    descriptionKey: 'template.bold.description',
    color: '#dc2626',
  },
  {
    id: 'minimal',
    labelKey: 'template.minimal.label',
    descriptionKey: 'template.minimal.description',
    color: '#111827',
  },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]['id'];

export function templateOf(id: string | undefined): TemplateId {
  return TEMPLATES.some((t) => t.id === id) ? (id as TemplateId) : 'classic';
}

/** Columns of the product grid for each template. */
export const GRID_CLASS: Record<TemplateId, string> = {
  classic: 'grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4',
  bold: 'grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3',
  minimal: 'grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-4 lg:grid-cols-5',
};

export const SELLING_MODES = [
  {
    id: 'online',
    labelKey: 'mode.online.label',
    descriptionKey: 'mode.online.description',
  },
  {
    id: 'physical',
    labelKey: 'mode.physical.label',
    descriptionKey: 'mode.physical.description',
  },
  {
    id: 'dropshipping',
    labelKey: 'mode.dropshipping.label',
    descriptionKey: 'mode.dropshipping.description',
  },
  {
    id: 'print_on_demand',
    labelKey: 'mode.print_on_demand.label',
    descriptionKey: 'mode.print_on_demand.description',
  },
  {
    id: 'digital',
    labelKey: 'mode.digital.label',
    descriptionKey: 'mode.digital.description',
  },
  {
    id: 'migrate',
    labelKey: 'mode.migrate.label',
    descriptionKey: 'mode.migrate.description',
  },
] as const;
