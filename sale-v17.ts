import { replaceRunText, readZip, writeZip } from './docx';
import { partyRecords, type AppState } from './logic';
import { isMinorParty, guardianIds } from './minor-parties';
import { isEntity } from './party-entities';
import { personalAddress } from './party-address';

export const SALE_V17_HASH = 'bbd4b891059650cbe6dfa7a9653d3d2b2f9c5e28e22fcd4e2123dd212868ec16';
const paragraph = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const text = (xml: string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1]).join('').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

/** Keep structural prototypes outside the legacy placeholder validator. */
export function adaptSaleV17(xml: string): string {
  const minorStart = '<IF MINOR VENDEE — REPEAT EACH MINOR; INCLUDE ASSIGNED GUARDIAN DETAILS AT THEIR APPLICABLE LAST MINOR>';
  const minorEnd = '< END IF MINOR VENDEE — REPEAT EACH MINOR; INCLUDE ASSIGNED GUARDIAN DETAILS AT THEIR APPLICABLE LAST MINOR>';
  const sourceParagraphs = [...xml.matchAll(paragraph)];
  const start = sourceParagraphs.find(p => text(p[0]).trim() === minorStart);
  const end = sourceParagraphs.find(p => text(p[0]).trim() === minorEnd);
  if (!start || !end || end.index! <= start.index!) throw Error('Sale v17 minor registration boundaries are missing.');
  const prototype = xml.slice(start.index! + start[0].length, end.index);
  xml = xml.slice(0, start.index) + '<w:p><!--sale-v17-minor-form:' + encodeURIComponent(prototype) + '--><w:r><w:t>SALE_V17_MINOR_FORM_SLOT</w:t></w:r></w:p>' + xml.slice(end.index! + end[0].length);
  let condition = '';
  return xml.replace(paragraph, p => {
    const t = text(p).trim();
    const opening = /^<IF (VENDOR IS MINOR\/ VENDEE IS MINOR|VENDOR IS REPRESENTED BY A REPRESENTATIVE|VENDEE IS REPRESENTED BY A REPRESENTATIVE)>$/.exec(t);
    if (opening) { condition = opening[1]; return ''; }
    if (condition && /^<END IF /.test(t)) { condition = ''; return ''; }
    if (condition) return '<!--sale-v17-caption:' + encodeURIComponent(condition) + ':' + encodeURIComponent(p) + '-->';
    return replaceRunText(p, /<Ground Floor:\/First Floor:\/Second Floor:>\s*<Ground Floor plinth area\/First Floor plinth area\/ Second Floor plinth area> square feets/g,
      () => '<Plinth Area> square feets consisting of <Floor Details>');
  });
}

export async function finishSaleV17(blob: Blob, state: AppState): Promise<Blob> {
  const entries = await readZip(new Uint8Array(await blob.arrayBuffer()));
  const document = entries.find(e => e.name === 'word/document.xml')!;
  let xml = new TextDecoder().decode(document.data);
  xml = xml.replace(/<!--sale-v17-caption:([^:]*):([\s\S]*?)-->/g, (_, encodedCondition, encodedParagraph) => {
    const condition = decodeURIComponent(encodedCondition);
    const sides = condition.startsWith('VENDEE') ? ['claimant'] as const : condition.startsWith('VENDOR IS REPRESENTED') ? ['executant'] as const : ['executant', 'claimant'] as const;
    if (condition.includes('IS MINOR')) {
      return (['executant', 'claimant'] as const).filter(side => partyRecords(state, side).some(p => isMinorParty(p.values, side) || !!p.values[side + 'WardName'])).map(side => {
        const alignment = side === 'executant' ? 'left' : 'right';
        const indent = side === 'executant' ? 'right' : 'left';
        let p = decodeURIComponent(encodedParagraph).replace(/<w:jc\b[^>]*\/>|<w:ind\b[^>]*\/>/g, '');
        p = p.replace('<w:rPr>', '<w:ind w:' + indent + '="4880"/><w:jc w:val="' + alignment + '"/><w:rPr>');
        return p;
      }).join('');
    }
    const applicable = sides.some(side => partyRecords(state, side).some(p => isEntity(p.values, side) || (side === 'executant' && ['gpa', 'agpa'].includes(state.saleDocument || ''))));
    return applicable ? decodeURIComponent(encodedParagraph) : '';
  });
  xml = xml.replace(paragraph, p => {
    const encoded = /<!--sale-v17-minor-form:([\s\S]*?)-->/.exec(p)?.[1];
    if (!encoded) return p;
    const prototype = decodeURIComponent(encoded);
    const claimants = partyRecords(state, 'claimant');
    return claimants.filter(p => isMinorParty(p.values, 'claimant')).map(minor => {
      const ids = guardianIds(minor.values);
      const guardians = ids.filter(id => {
        const represented = claimants.filter(p => isMinorParty(p.values, 'claimant') && guardianIds(p.values).includes(id));
        return represented.at(-1)?.id === minor.id;
      }).map(id => claimants.find(p => p.id === id)).filter(Boolean);
      const guardianValues = ids.length ? guardians.map(p => p!.values) : [{
        claimantName: minor.values.claimantGuardianName || '',
        claimantRelativeName: minor.values.claimantGuardianRelativeName || '',
        claimantRelation: minor.values.claimantGuardianRelation || '',
        claimantHNo: minor.values.claimantGuardianHNo || '',
        claimantLocality: minor.values.claimantGuardianLocality || '',
        claimantVillage: minor.values.claimantGuardianVillage || '',
        claimantMandal: minor.values.claimantGuardianMandal || '',
        claimantDistrict: minor.values.claimantGuardianDistrict || '',
        claimantState: minor.values.claimantGuardianState || '',
        claimantPinCode: minor.values.claimantGuardianPinCode || '',
      }];
      const values: Record<string,string> = {
        'MINOR NAME': minor.values.claimantName || '',
        'MINOR RELATION NAME': [minor.values.claimantRelation, minor.values.claimantRelativeName].filter(Boolean).join(' '),
        'Minor Address': personalAddress(minor.values, 'claimant'),
        'GUARDIAN NAME': guardianValues.map(v => v.claimantName).filter(Boolean).join(' and '),
        'GUARDIAN RELATION NAME': guardianValues.map(v => v.claimantRelativeName).filter(Boolean).join(' and '),
        'Guardian Address': guardianValues.map(v => personalAddress(v, 'claimant')).filter(Boolean).join(' / '),
      };
      // Floating text boxes in the source duplicate identities and clip long
      // addresses. Use normal flowing cells with the source font and borders.
      const font = '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="28"/></w:rPr>';
      const line = (value: string) => replaceRunText('<w:p><w:pPr><w:keepLines/><w:spacing w:after="80"/><w:jc w:val="left"/></w:pPr><w:r>' + font + '<w:t>VALUE</w:t></w:r></w:p>', /VALUE/, () => value);
      const cell = (width: number, value: string) => '<w:tc><w:tcPr><w:tcW w:w="' + width + '" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>' + line(value) + '</w:tc>';
      const row = (name: string, relation: string, address: string, role: string) => '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="2800" w:hRule="atLeast"/></w:trPr>'
        + cell(2700, '') + cell(2700, '') + cell(4360, [name, relation, address ? 'R/o ' + address : '', role].filter(Boolean).join(', ')) + '</w:tr>';
      const borders = prototype.match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/)?.[0] || '';
      const heading = line('PHOTOGRAPHS AND FINGERPRINTS AS PER SECTION 32A OF REGISTRATION ACT, 1908.')
        .replace('<w:pPr>', '<w:pPr><w:pageBreakBefore/><w:keepNext/>')
        .replace('<w:jc w:val="left"/>', '<w:jc w:val="center"/>')
        .replace('</w:rPr>', '<w:u w:val="single"/></w:rPr>');
      const labels = '<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' + cell(2700, 'FINGER PRINT / THUMB') + cell(2700, 'PHOTO') + cell(4360, 'NAME AND ADDRESS') + '</w:tr>';
      const guardianRows = guardianValues.map(v => row(v.claimantName || '', [v.claimantRelation, v.claimantRelativeName].filter(Boolean).join(' '), personalAddress(v, 'claimant'), 'GUARDIAN')).join('');
      return heading + '<w:tbl><w:tblPr><w:tblW w:w="9760" w:type="dxa"/>' + borders + '</w:tblPr><w:tblGrid><w:gridCol w:w="2700"/><w:gridCol w:w="2700"/><w:gridCol w:w="4360"/></w:tblGrid>'
        + labels + row(values['MINOR NAME'], values['MINOR RELATION NAME'], values['Minor Address'], 'MINOR') + guardianRows + '</w:tbl>'
        + line('SIGNATURES OF WITNESSES: -               SIGNATURE/S OF EXECUTANT/S') + line('1.                                                      2.');

    }).join('');
  });
  document.data = new TextEncoder().encode(xml);
  return new Blob([await writeZip(entries) as any], { type: blob.type });
}
