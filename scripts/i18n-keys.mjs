// Property names whose values are identifiers, formulae or drawing data, never prose.
// Shared by the translation checker (i18n.mjs) and the translator's tool (tr-tool.mjs).
export const SKIP_KEYS = new Set(['as', 'skill', 
  // identity and classification
  'id', 'kind', 'level', 'field', 'topics', 'symbol', 'hazards', 'ppe', 'form', 'type', 'mode', 'role', 'next', 'related',
  // chemistry written in symbols
  'equations', 'equation', 'formula',
  // references to scene items, reagents, tools and controls
  'reagent', 'to', 'tool', 'tools', 'item', 'from', 'at', 'how', 'in', 'on', 'if', 'burette', 'flask', 'control', 'meter',
  'indicator', 'probe', 'of', 'fromPort', 'toPort', 'during', 'apply', 'acid', 'pip',
  // at the microscope: slide modules, their places, layers and classes of cell
  'slide', 'opts', 'layer', 'cls', 'need',
  // drawing data
  'icon', 'sfx', 'solid', 'solidKind', 'metal', 'medium', 'ease', 'by', 'side', 'shape', 'color', 'flame', 'gas', 'liquid',
  // particle view
  'species', 'alt', 'sink', 'rise', 'a', 'b', 'also', 'out',
]);

export const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(.*\))$/i;
