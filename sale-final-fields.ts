import type { Field, LinkOption } from './fields';
import { deedDate } from './deed-format';

export const SALE_FINAL_HASH = 'e007d5376175d9d380c3c82239b03650969a51efcd1890b4a06c89310913f96e';
export const SALE_V15_HASH = '7f625dab7a8043a61b5636f422406be2ae5cf481e4bdfcf481677cd729c9ed71';
export const SALE_FINAL_OPTION_IDS = ['previousRegisteredDeed', 'earlierRegisteredDeed', 'jointAcquisition', 'rera'] as const;
export const SALE_FINAL_OPTIONS: LinkOption[] = [
  ...(['Previous', 'Earlier'] as const).map(label => {
    const prefix = label.toLowerCase();
    return { id: prefix + 'RegisteredDeed', label: label + ' Registered Deed', telugu: '', note: 'Independent historical title record for this property.', fields: [
      { id: prefix + 'LinkDocType', label: 'Document type', ph: label + ' Link Doc Type' },
      { id: prefix + 'LinkDocNo', label: 'Document number', ph: label + ' Link Doct.No.' },
      { id: prefix + 'LinkDocDate', label: 'Execution date', ph: label + ' Link Doct.Date', type: 'date' },
      { id: prefix + 'LinkSro', label: 'Sub-Registrar Office', ph: label + ' Sub Registrar' },
      { id: prefix + 'LinkSroCode', label: 'SRO code', ph: label + ' Sub Registrar Code', hidden: true },
    ] as Field[] };
  }),
  { id: 'jointAcquisition', label: 'Historical Joint Acquisition', telugu: '', note: 'Original acquisition facts; separate from shares being sold now. Enter the historical vendor share exactly as it should print, including the vendor name where needed.', fields: [
    { id: 'otherOriginalJointPurchasers', label: 'Other Original Joint Purchasers', ph: 'Other Original Joint Purchasers' },
    { id: 'originalAcquisitionExtent', label: 'Original Acquisition Extent (Sq.yards)', ph: 'Original Acquisition Extent' },
    { id: 'historicalVendorShare', label: 'Historical Vendor Share', ph: 'Historical Vendor Share' },
    { id: 'historicalVendorShareExtent', label: 'Historical Vendor Share Extent (Sq.yards)', ph: 'Historical Vendor Share Extent in Sq.yards' },
  ] },
  { id: 'rera', label: 'RERA Registration Details', telugu: '', note: 'Optional source-supported RERA particulars for this property.', fields: [
    { id: 'reraRegistrationNo', label: 'RERA registration number', ph: 'REGISTRATION NO.' },
    { id: 'reraRegistrationDate', label: 'RERA registration date', type: 'date', ph: 'DD-MM-YYYY' },
  ] },
];

export function saleFinalRecordErrors(values: Record<string,string>, invalidFields?: string[]): string[] {
  const option = SALE_FINAL_OPTIONS.find(item => item.id === values.linkOption);
  if (!option || !option.fields.some(field => !!values[field.id]?.trim())) return [];
  const missing: string[] = [];
  const report = (id: string, qualifier = '') => {
    missing.push(qualifier + option.fields.find(field => field.id === id)!.label);
    invalidFields?.push(id);
  };
  const require = (ids: string[]) => {
    for (const id of ids) if (!values[id]?.trim()) report(id);
  };
  if (option.id === 'previousRegisteredDeed' || option.id === 'earlierRegisteredDeed') {
    const prefix = option.id === 'previousRegisteredDeed' ? 'previous' : 'earlier';
    require([prefix+'LinkDocType', prefix+'LinkDocNo', prefix+'LinkDocDate', prefix+'LinkSro']);
  } else if (option.id === 'rera') require(['reraRegistrationNo']);
  else {
    if (values.otherOriginalJointPurchasers || values.originalAcquisitionExtent) require(['otherOriginalJointPurchasers','originalAcquisitionExtent']);
    if (values.historicalVendorShare || values.historicalVendorShareExtent) require(['historicalVendorShare','historicalVendorShareExtent']);
  }
  for (const field of option.fields) if (field.type === 'date' && values[field.id] && !deedDate(values[field.id])) report(field.id, 'valid ');
  for (const id of ['originalAcquisitionExtent','historicalVendorShareExtent']) if (values[id] && (!/^\d+(?:\.\d+)?$/.test(values[id].trim()) || Number(values[id]) <= 0)) report(id, 'positive ');
  return missing.length ? [option.label+': enter '+[...new Set(missing)].join(', ')+'.'] : [];
}

export const SALE_V16_HASH = "d5d48a131a5a04436231cecb8174f8665baf638b66d6a59e681302b20fe9baef";
