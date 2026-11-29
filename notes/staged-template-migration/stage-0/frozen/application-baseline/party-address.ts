/** Personal address presentation; labels exist only alongside entered values. */
export function personalAddress(values: Record<string, string>, prefix = ''): string {
  const v = (key: string) => values[prefix + key]?.trim() || '';
  const suffix = (value: string, word: string) => new RegExp('\\b' + word + '$', 'i').test(value) ? value : value + ' ' + word;
  const label = (value: string, text: string) => value.toLowerCase().startsWith(text.toLowerCase()) ? value : text + value;
  return [v('HNo') && label(v('HNo'), 'H.No.'), v('Locality'),
    v('Village') && suffix(v('Village'), 'Village'), v('Mandal') && suffix(v('Mandal'), 'Mandal'),
    v('District') && label(v('District'), 'District:'), v('State') && label(v('State'), 'State:'),
    v('PinCode') && label(v('PinCode'), 'Pin Code:')].filter(Boolean).join(', ');
}
