// Use the same job-row fields as the Doer Panel for editing and editing QC.
// The worksheet and planned column identify the stage even on older MIS rows.
const editorColumns = {
  '1i3-z4Vkk3nj-QRx3tHKVX3lXpj0MuMfrIf1oBZr9xGw': {
    'poster fms': { J: 'BP', U: 'BP', AH: 'BP' },
    'reel fms': { Q: 'BU', R: 'D', Z: 'BU', AA: 'D', AM: 'BU', AN: 'D' },
  },
  '1hFl9Wgl5IeaCJynLBu-0CgfmAYjxvv2oMVIUN8aVKPQ': { fms: { AF: 'AI', F: 'E' } },
  '1yXt2eIwx9a0b6GecUZc2xqFXOeEK3cBP5vxkGwwjStE': {
    fms: { S: 'J', X: 'CJ', AC: 'J', AI: 'CK' },
  },
  '1LY7iqyjTecVvbEYCVtYZsFftCGfjA9PWT9AoyzIUYd4': { fms: { AV: 'CG' } },
  '12h_JqmDmTM2gkj865bOXLd3w0qOrT8_hu9nwOrtmEp8': {
    'job card': { CY: 'GN', DK: 'GQ', DX: 'EC', EI: 'GR' },
  },
  '1dawa7oLtH_XTEoYaqCHlAe9pN3Jg3Y35-8pNbe6M8uY': { fms: { BS: 'CF' } },
};

const verifiedAliases = new Map([
  ['dravesh', 'dravesh nishad'], ['tushar', 'tushar sahu'],
  ['ghanshyam', 'ghanshyam choudhary'], ['amanraj dewangan', 'aman raj dewangan'],
  ['gajendra', 'gajendra kumar sahu'], ['gajendra sahu', 'gajendra kumar sahu'],
  ['vinay', 'vinay naashaa'], ['vinay nasha', 'vinay naashaa'],
  ['imtiyaz', 'imtiyaz khan'], ['devraj', 'devraj sahu'],
  ['sanjay', 'sanjay nagar'], ['rahebar', 'rahebar khan'], ['bipin kushwaha', 'bipin'],
]);

export function editorOwnerRange(sheetId, plannedRef) {
  const match = String(plannedRef || '').trim().match(/^(.+)!\$?([A-Z]+)\$?(\d+)/i);
  if (!match) return '';
  const [, label, plannedColumn, start] = match;
  const tab = label.trim().replace(/^'|'$/g, '').replace(/''/g, "'").toLowerCase();
  const id = String(sheetId || '').trim();
  const workbook = Object.hasOwn(editorColumns, id) ? editorColumns[id] : null;
  const table = workbook && Object.hasOwn(workbook, tab) ? workbook[tab] : null;
  const ownerColumn = table?.[plannedColumn.toUpperCase()];
  return ownerColumn ? `${label}!${ownerColumn}${start}:${ownerColumn}` : '';
}

export function normalizeEditorName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’\-]*$/u.test(name) ||
      /\b(?:and|team|editors?|unassigned|freelancer)\b/i.test(name)) return '';
  return verifiedAliases.get(name) || name;
}
