import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';
import { appStateFor, draftReducer, newDraft, fieldKey } from './source-draft';
import { renderPartitionDeed, validatePartitionTemplate } from './partition-template';
import { docxToText, readZip, writeZip } from './docx';

async function fixture() {
  let draft = draftReducer(newDraft(), {
    type: 'instrument',
    instrumentId: 'partition',
    variantId: 'co-owner-partition',
  });
  const variants = [
    ['Open Place', ''],
    ['Vacant Plot', ''],
    ['Part open place', ''],
    ['Demolished', ''],
    ['Residential', 'Finished'],
    ['Residential', 'Semi-Finished'],
    ['Flat', 'Finished'],
    ['Flat', 'Semi-Finished'],
  ];
  for (let index = 0; index < 7; index++)
    draft = draftReducer(draft, { type: 'add-property', id: 'extra-' + index });
  const ids = draft.partitionData!.schedules.flatMap((schedule) => schedule.partIds);
  const manual = { ...draft.manual };
  for (const [index, schedule] of draft.partitionData!.schedules.entries()) {
    const values = {
      executantName: ['RAVI KUMAR', 'ANITHA RAO'][index],
      executantRelation: 'S/O',
      executantRelativeName: 'PARENT ' + index,
      executantAge: '40',
      executantDob: '1986-01-01',
      executantOccupation: 'Business',
      executantHNo: '1-2-3',
      executantLocality: 'LOCALITY',
      executantVillage: 'VILLAGE',
      executantMandal: 'MANDAL',
      executantDistrict: 'DISTRICT',
      executantState: 'Telangana',
      executantPinCode: '500001',
      executantAadhaar: '123456789012',
      executantMobile: '9876543210',
      executantPan: 'ABCDE1234F',
    };
    for (const [key, value] of Object.entries(values))
      manual[fieldKey('executant', schedule.partitionerId, key)] = value;
  }
  ids.forEach((id, index) => {
    const [category, stage] = variants[index % variants.length];
    const fields = {
      category,
      flatStage: stage,
      houseStage: stage,
      extentSqYards: '200',
      extentSqMeters: '167.23',
      partitionDeclaredValue: String((index + 1) * 100000),
      village: 'PLACE ' + index,
      locality: 'LOCALITY ' + index,
      mandal: 'Mandal',
      district: 'District',
      pinCode: '500001',
      propState: 'Telangana',
      surveyNo: '101/' + index,
      plotNo: String(index + 1),
      bearingHNo: '6-2-' + index + '<అ>',
      boundaryNorth: 'North ' + index,
      boundarySouth: 'South ' + index,
      boundaryEast: 'East ' + index,
      boundaryWest: 'West ' + index,
      sro: 'Hyderabad',
      regDistrict: 'Hyderabad',
      flatNo: '302',
      flatFloorNo: 'Third',
      apartmentName: 'Sample Residency',
      superBuiltUpAreaSqFt: '1200',
      parkingAreaSqFt: '100',
      udsSqYards: '40',
      totalLandExtent: '1000',
      roofMaterial: 'RCC',
      nearAdjacent: 'near H.No.',
      nearHNo: '10-20',
      flatNorth: 'Flat North',
      flatSouth: 'Flat South',
      flatEast: 'Flat East',
      flatWest: 'Flat West',
    };
    for (const [key, value] of Object.entries(fields))
      manual[fieldKey('property', id, key)] = value;
  });
  manual['property|transaction|executionDate'] = '2026-12-08';
  const first = ids[0];
  const records = {
    title: {
      linkOption: 'linkDoc',
      linkDocType: 'Sale Deed',
      linkDocNo: 'TITLE-ONE/2020',
      linkDocDate: '2020-02-03',
      linkSro: 'Warangal',
      municipalLinkAuthority: 'Tahsildar & Joint Sub-Registrar Office',
    },
    tax1: {
      linkOption: 'houseTax',
      houseTaxReceiptNo: 'RECEIPT-ONE',
      taxPaidDate: '2026-01-02',
      localBodyName: 'Council One',
    },
    tax2: {
      linkOption: 'houseTax',
      houseTaxReceiptNo: 'RECEIPT-TWO',
      taxPaidDate: '2026-03-04',
      localBodyName: 'Council Two',
    },
  };
  for (const [id, values] of Object.entries(records)) {
    draft.linkPropertyRecords[id] = first;
    for (const [key, value] of Object.entries(values)) manual[fieldKey('link', id, key)] = value;
  }
  draft.structureDetailsBySchedule[ids[4]] = {
    totalFloors: '2',
    rows: [
      {
        id: 'ground',
        floorNo: 'Ground',
        structureType: 'R.C.C.',
        customStructureType: '',
        stage: 'Finished',
        buildingAge: '5',
        builtUpAreaSqFt: '900',
      },
      {
        id: 'first',
        floorNo: 'First',
        structureType: 'R.C.C.',
        customStructureType: '',
        stage: 'Finished',
        buildingAge: '5',
        builtUpAreaSqFt: '400',
      },
      {
        id: 'wall',
        floorNo: '',
        structureType: 'Compound Wall',
        customStructureType: '',
        stage: 'Finished',
        buildingAge: '5',
        builtUpAreaSqFt: '',
        runningFeet: '80',
      },
    ],
  };
  return {
    state: appStateFor({ ...draft, manual }),
    bytes: new Uint8Array(await readFile('partition-deed-template-v2.docx')),
  };
}

describe('Partition source rendering', () => {
  it('omits a single-part heading per schedule and keeps multi-part headings left aligned', async () => {
    const { state, bytes } = await fixture();
    const result = await renderPartitionDeed(state, bytes);
    const generated = new Uint8Array(await result.blob.arrayBuffer());
    const text = await docxToText(generated);
    const b = text.slice(text.indexOf('SCHEDULE “B”'));
    expect(b).not.toContain('PART (1)');
    expect(text).toContain('PART (8)');
    expect(text).not.toContain('[IF Schedule Part Count');
    expect(text).not.toContain('[END IF]');
    const entries = await readZip(generated);
    const xml = new TextDecoder().decode(entries.find(e => e.name === 'word/document.xml')!.data);
    const xmlErrors: string[] = [];
    new DOMParser({ errorHandler: { warning: () => {}, error: message => xmlErrors.push(message), fatalError: message => xmlErrors.push(message) } }).parseFromString(xml, 'application/xml');
    expect(xmlErrors).toEqual([]);
    const headings = (xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || []).filter(p => /PART \([1-8]\)/.test(p));
    expect(headings).toHaveLength(8);
    for (const heading of headings) expect(heading).toContain('<w:jc w:val="left"/>');
  });
  it('prints the selected total and repeats custody for each set retained by a party', async () => {
    const { state, bytes } = await fixture();
    state.partitionData!.schedules[0].documentSetCount = 2;
    const result = await renderPartitionDeed(state, bytes);
    const text = await docxToText(new Uint8Array(await result.blob.arrayBuffer()));
    expect(text).toContain('(3) sets i.e. 2 ORIGINAL sets & 1 DUPLICATE set');
    expect(text).toContain('the 2 ORIGINAL sets will be retained by party no.1');
    expect(text).toContain('the 1 DUPLICATE set will be retained by party no.2');
  });
  it('renders Party 2 cash settlement between property schedules A and C', async () => {
    const { state, bytes } = await fixture();
    const data = state.partitionData!;
    const second = data.schedules[1];
    const thirdId = 'third-cash-example';
    state.additionalExecutants.push({ ...structuredClone(state.additionalExecutants[0]), id: thirdId, values: { ...state.additionalExecutants[0].values, executantName: 'THIRD PARTITIONER' } });
    data.schedules.push({ id: 'schedule-c', partitionerId: thirdId, partIds: second.partIds, setDescription: 'Triplicate' });
    second.partIds = [];
    second.allotmentType = 'cash';
    second.cashSettlement = { amount: '125000.50', payerIds: [data.schedules[0].partitionerId, thirdId], status: 'paid', method: 'RTGS', date: '2026-12-12', reference: 'CASH-REF-123' };
    const result = await renderPartitionDeed(state, bytes);
    let text = await docxToText(new Uint8Array(await result.blob.arrayBuffer()));
    expect(text).toContain('SCHEDULE “B”');
    expect(text).toContain('SCHEDULE “C”');
    expect(text).toContain('ANITHA RAO acknowledges receipt of Rs.1,25,000.50/- from RAVI KUMAR & THIRD PARTITIONER by RTGS, reference CASH-REF-123 on 12-12-2026');
    expect(text).toContain('No immovable property is allotted to ANITHA RAO under this deed.');
    expect(text.slice(text.indexOf('SCHEDULE “B”'), text.indexOf('SCHEDULE “C”'))).not.toContain('PART (1)');
    second.cashSettlement.status = 'payable';
    const payable = await renderPartitionDeed(state, bytes);
    text = await docxToText(new Uint8Array(await payable.blob.arrayBuffer()));
    expect(text).toContain('Receipt is not acknowledged under this deed.');
    expect(text).not.toContain('acknowledges receipt');
  });
  it('does not omit unassigned properties when Download Anyway is selected', async () => {
    const { state, bytes } = await fixture();
    state.partitionData!.schedules[1].partIds = [];
    await expect(renderPartitionDeed(state, bytes, true)).rejects.toThrow('Assign every property');
  });
  it('keeps each assessment paired with its own house number and preserves saved facts', async () => {
    const { state, bytes } = await fixture();
    state.form.housePtinPairs = JSON.stringify([
      { id: 'one', houseNo: '6-2-11', ptin: 'PTIN-ONE' },
      { id: 'two', houseNo: '6-2-12', ptin: 'PTIN-TWO' },
    ]);
    const before = JSON.stringify(state);
    const result = await renderPartitionDeed(state, bytes);
    const text = await docxToText(new Uint8Array(await result.blob.arrayBuffer()));
    expect(text).toContain('Assessment No.PTIN-ONE bearing H.No.6-2-11');
    expect(text).toContain('Assessment No.PTIN-TWO bearing H.No.6-2-12');
    expect(JSON.stringify(state)).toBe(before);
  });

  it('retains added source prose inside the repeated title section', async () => {
    const { state, bytes } = await fixture();
    const entries = await readZip(bytes);
    const document = entries.find((entry) => entry.name === 'word/document.xml')!;
    let xml = new TextDecoder().decode(document.data);
    xml = xml.replace(/(<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>)/g, (paragraph) => {
      if (!paragraph.includes('Rectification Deed:')) return paragraph;
      return '<w:p><w:r><w:t>ADDITIONAL TITLE ACKNOWLEDGEMENT</w:t></w:r></w:p>' + paragraph;
    });
    document.data = new TextEncoder().encode(xml);
    const result = await renderPartitionDeed(state, await writeZip(entries));
    const text = await docxToText(new Uint8Array(await result.blob.arrayBuffer()));
    expect(text).toContain('ADDITIONAL TITLE ACKNOWLEDGEMENT');
  });

  it('preserves all eight source branches while repeating schedule parts', async () => {
    const { state, bytes } = await fixture();
    await validatePartitionTemplate(bytes);
    const result = await renderPartitionDeed(state, bytes);
    const text = await docxToText(new Uint8Array(await result.blob.arrayBuffer()));
    expect(text).toContain('RAVI KUMAR');
    expect(text).toContain('ANITHA RAO');
    expect(text).toContain('(2nd Party)');
    expect(text).not.toContain('3rd party');
    expect(text).toContain('PART (8)');
    expect(text).toContain('SCHEDULE “B”');
    expect(text).toContain('Schedule “B” Value of Rs. 9,00,000');
    expect(text).toContain('Chargeable Schedules “B” Value of Rs.9,00,000');
    expect(text).not.toMatch(/IF\s*<(?:OPEN|FINISHED|SEMI|DEMOLISHED)/);
    expect(text).not.toContain('<Schedule');
    expect(text).toContain('SIGN/S OF THE PARTITIONERS');
    expect(text).toContain('(9) sets i.e. 8 ORIGINAL sets & 1 DUPLICATE set');
    expect(text).toContain('the 8 ORIGINAL sets will be retained by party no.1');
    expect(text).toContain('the 1 DUPLICATE set will be retained by party no.2');
    expect(text).toContain('<అ>');
    expect(text).toContain('Boundaries of Apartment Sample Residency:');
    expect(text).not.toMatch(/situated (?:near|adjacent) House No\./);
    expect(text).toContain('40 Sq.yds equivalent to 33.45 square meters');
    expect(text).toContain('& plot no/s. 3');
    expect(text).toContain('TITLE-ONE/2020');
    expect(text).toContain('Tahsildar & Jt. Sub-Registrar');
    expect(text).toContain('RECEIPT-ONE');
    expect(text).toContain('RECEIPT-TWO');
    expect(text).toContain('04-03-2026');
    expect(text).toContain('1300');
    expect(text).toContain('80');
    expect(result.unmapped).toEqual([]);
  });
});
