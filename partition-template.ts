import {
  readZip,
  writeZip,
  replaceRunText,
  ensureStampPaperSpace,
  omitBlankScheduleFields,
  type MergeResult,
} from './docx';
import { loadTemplate } from './template';
import { ALL_FIELDS, type StructureDetail } from './fields';
import { isCompoundWall } from './house-valuation';
import { partyRecords, scheduleRecords, type AppState } from './logic';
import { scheduleMergesFor, mergeValues } from './merge';
import { deedDate, executionDeedDate, deedAadhaar, deedMobile } from './deed-format';
import { formatDeedAmount } from './deed-money';
import { partitionScheduleLetter, partitionValuation, isCashSchedule, partitionCashErrors, partitionDocumentSets } from './partition';
import { ENCLOSURE_RECITALS, type EnclosureRecitalKind } from './enclosure-records';
import { parsePropertyHousePtinPairs } from './property-house-ptin';
import { normalizePropertyPlaceName } from './place-names';

export const PARTITION_SOURCE_HASH =
  '77940fdb06af47771556d4e322169c8b8c5d7939fe133b2b32d0be9d8fd2f2e2';
const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
const textOf = (xml: string) =>
  [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
    .map((match) => decode(match[1]))
    .join('');
const normalized = (text: string) =>
  text
    .toLowerCase()
    .replace(/scheduel/g, 'schedule')
    .replace(/schedule\s*a?\s*part\s*1?/gi, '')
    .replace(/schedule\s*a/gi, '')
    .replace(/[^a-z0-9]/g, '');
const ordinal = (number: number) =>
  number +
  (number % 100 >= 11 && number % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][number % 10] || 'th');
const join = (items: string[]) =>
  items.length > 1 ? items.slice(0, -1).join(', ') + ' & ' + items.at(-1) : items[0] || '';
const amount = (paise: bigint | null) =>
  paise === null
    ? ''
    : formatDeedAmount(`${paise / 100n}.${String(paise % 100n).padStart(2, '0')}`);

const propertyAliases: Record<string, string> = {
  areainsqyards: 'extentSqYards',
  extentinsqyards: 'extentSqYards',
  areainsqmeters: 'extentSqMeters',
  extentinsqmeters: 'extentSqMeters',
  surveynumbers: 'surveyNo',
  surveyno: 'surveyNo',
  plotno: 'plotNo',
  plotnos: 'plotNo',
  bearinghno: 'bearingHNo',
  subjecthouseno: 'bearingHNo',
  nearbyhousenumber: 'nearHNo',
  nearhno: 'nearHNo',
  locality: 'locality',
  village: 'village',
  mandal: 'mandal',
  district: 'district',
  pincode: 'pinCode',
  localbodyname: 'partitionLocalBodyName',
  localbodytype: 'localAuthorityType',
  registrationdistrict: 'districtRegistrar',
  registrationsubdistrict: 'sro',
  northboundary: 'boundaryNorth',
  southboundary: 'boundarySouth',
  eastboundary: 'boundaryEast',
  westboundary: 'boundaryWest',
  northboundaryofapartment: 'aptNorth',
  southboundaryofapartment: 'aptSouth',
  eastboundaryofapartment: 'aptEast',
  westboundaryofapartment: 'aptWest',
  northboundaryofflat: 'flatNorth',
  southboundaryofflat: 'flatSouth',
  eastboundaryofflat: 'flatEast',
  westboundaryofflat: 'flatWest',
  flatno: 'flatNo',
  floorno: 'flatFloorNo',
  apartmentcomplexname: 'apartmentName',
  builtuparea: 'superBuiltUpAreaSqFt',
  carparkingarea: 'parkingAreaSqFt',
  uds: 'udsSqYards',
  totallandextent: 'totalLandExtent',
  municipalhousenos: 'bearingHNo',
  taxesperannum: 'taxesPerAnnum',
  annualrentalvalue: 'annualRentalValue',
  tapconnectionno: 'tapConnectionNo',
  metersnos: 'metersNo',
  marketvaluepersqyard: 'govtRate',
  marketofvaluers: 'partitionDeclaredValue',
  ageofhouse: 'buildingAge',
  ageofflat: 'buildingAge',
};

function sourceParts(xml: string) {
  const body = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/)?.[1];
  if (!body) throw Error('Partition source has no document body.');
  const nodes = body.match(/<w:(p|tbl|sectPr)\b[^>]*>[\s\S]*?<\/w:\1>/g) || [];
  const words = nodes.map(textOf);
  const heading = words.findIndex((text) => /^SCHEDULE\s*[“"']A[”"']\s*[:-]/i.test(text.trim()));
  const declaration = words.findIndex((text) => text.trim() === 'DECLARATION');
  const branches = words.flatMap((text, index) => (/^IF\s*</.test(text.trim()) ? [index] : []));
  if (heading < 0 || declaration < 0 || branches.length !== 8)
    throw Error(
      'Partition template must retain its schedule heading, eight property branches and declaration.',
    );
  if (
    !words.some((text) => text.includes('Chargeable Schedules')) ||
    !words.some((text) => /SIGN\/S OF THE PARTITIONERS/.test(text))
  )
    throw Error('Partition source is missing its chargeable summary or signature caption.');
  return { nodes, words, heading, declaration, branches };
}

export async function validatePartitionTemplate(bytes: Uint8Array) {
  const entries = await readZip(bytes);
  const document = entries.find((entry) => entry.name === 'word/document.xml');
  if (!document) throw Error('Partition reference has no document.xml.');
  sourceParts(new TextDecoder().decode(document.data));
}

/** Repeat the supplied formatted blocks. Each part supplies only its own facts. */
export async function renderPartitionDeed(
  state: AppState,
  bytes?: Uint8Array,
  allowIncomplete = false,
): Promise<MergeResult> {
  const data = state.partitionData;
  if (!data) throw Error('Assign each property part to its partitioner’s schedule first.');
  const documentSets = partitionDocumentSets(data);
  const custodyGroups = data.schedules.flatMap((schedule, partyIndex) => {
    const sets = documentSets.filter(set => set.scheduleId === schedule.id);
    return sets.length ? [{ partyIndex, count: sets.length, description: sets[0].description }] : [];
  });
  const properties = scheduleRecords(state);
  const merges = scheduleMergesFor(state);
  const byId = new Map(
    properties.map((record, index) => [record.id, { record, merge: merges[index] }]),
  );
  const rawParties = partyRecords(state, 'executant').map((record, index) => ({
    ...record,
    id: index === 0 ? state.primaryExecutantId || 'primary' : record.id,
  }));
  const represented = rawParties.find(
    (record) =>
      record.values.executantPartyType && record.values.executantPartyType !== 'Individual',
  );
  if (represented)
    throw Error(
      `Partitioner ${represented.values.executantName || represented.id}: the supplied Partition reference needs matching ${represented.values.executantPartyType} identity wording. Retain these particulars in a labelled details draft for review.`,
    );
  const valuation = partitionValuation(
    data,
    Object.fromEntries(
      properties.map((record) => [record.id, record.values.partitionDeclaredValue || '']),
    ),
  );
  const errors = [...valuation.errors, ...partitionCashErrors(data)];
  const assignedIds = data.schedules.flatMap((schedule) => isCashSchedule(schedule) ? [] : schedule.partIds);
  const invalidGrouping =
    data.schedules.length < 2 ||
    data.schedules.every(isCashSchedule) ||
    data.schedules.length !== rawParties.length ||
    new Set(data.schedules.map((schedule) => schedule.id)).size !== data.schedules.length ||
    new Set(data.schedules.map((schedule) => schedule.partitionerId)).size !== rawParties.length ||
    data.schedules.some((schedule) =>
      !schedule.id || (!isCashSchedule(schedule) && !schedule.partIds.length) ||
      !rawParties.some((party) => party.id === schedule.partitionerId)) ||
    assignedIds.length !== properties.length ||
    new Set(assignedIds).size !== assignedIds.length ||
    assignedIds.some((id) => !byId.has(id));
  for (const schedule of data.schedules) {
    if (!rawParties.some((record) => record.id === schedule.partitionerId))
      errors.push('A partition schedule refers to a missing party.');
    if (!isCashSchedule(schedule) && schedule.partIds.some((id) => !byId.has(id)))
      errors.push('A partition schedule refers to a missing property part.');
  }
  if (
    properties.some(
      (record) => !data.schedules.some((schedule) => schedule.partIds.includes(record.id)),
    )
  )
    errors.push('Assign every property to a partition schedule.');
  if (invalidGrouping)
    throw Error('Assign every property to a partition schedule with one distinct partitioner per schedule. ' + errors.join(' '));
  if (errors.length && !allowIncomplete) throw Error(errors.join(' '));
  const source = bytes || (await loadTemplate('partition-deed-v2'));
  const entries = await readZip(source);
  const document = entries.find((entry) => entry.name === 'word/document.xml')!;
  const original = new TextDecoder().decode(document.data);
  const { nodes, words, heading, declaration, branches } = sourceParts(original);
  const missing = new Set<string>();
  const unmapped = new Set<string>();
  const parties = data.schedules.map((schedule) =>
    rawParties.find((record) => record.id === schedule.partitionerId),
  );
  const partyLabels = data.schedules.map((_, index) => ordinal(index + 1) + ' party');
  const schedulesText = join(
    data.schedules.flatMap((schedule, index) => isCashSchedule(schedule) ? [] : ['“' + partitionScheduleLetter(index) + '”']),
  );
  const global = mergeValues(state);
  const markerPrefix = '\uE000' + crypto.randomUUID().replace(/-/g, '') + ':';
  const markerPattern = new RegExp(markerPrefix + '\\d+\uE001', 'g');
  const insertedValues = new Map<string, string>();
  const globalValue = (tag: string): string | undefined => {
    const key = normalized(tag);
    if (key === 'intheshapeofcash') return '';
    if (key === 'amongthefamilymemberscoowners')
      return state.draft === 'Family Partition'
        ? 'AMONG THE FAMILY MEMBERS'
        : 'AMONG THE CO-OWNERS';
    if (key === 'familymembersrelationshipcoowners')
      return state.draft === 'Family Partition'
        ? data.familyRelationship || 'family members'
        : 'co-owners';
    if (key === 'executiondate') return executionDeedDate(state.form.executionDate || '');
    if (key === 'subregistrar') return data.executionSro ?? state.form.sro ?? '';
    if (key === 'district') return data.executionDistrict ?? state.form.district ?? '';
    if (key === 'propertystate') return data.executionState ?? state.form.propState ?? '';
    if (key === 'chargeablescheduledescription') return valuation.chargeableDescription;
    if (key === 'chargeableschedulesvalue') return amount(valuation.chargeablePaise);
    if (key === 'stampofrs')
      return global['Stamp of Rs/-'] || global['Stamp of Rs./-'] || state.form.stampValue || '';
    return global[tag];
  };
  function bind(block: string, value: (tag: string) => string | undefined) {
    return block.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
      let output = paragraph;
      for (let pass = 0; pass < 4 && /<[^<>]+>/.test(textOf(output)); pass++) {
        const before = output;
        output = replaceRunText(output, /<([^<>]+)>/g, (match) => {
          const tag = match[1].trim();
          const result = /^Rs\./.test(tag) && tag.includes(markerPrefix) ? tag : value(tag);
          if (result === undefined) {
            unmapped.add(tag);
            return '';
          }
          if (!result) missing.add(tag);
          if (!result) return '';
          const marker = markerPrefix + insertedValues.size + '\uE001';
          insertedValues.set(marker, result);
          return marker;
        });
        if (before === output) break;
      }
      return output;
    });
  }
  function partyValue(tag: string, index: number): string | undefined {
    const values = parties[index]?.values || {};
    const key = normalized(tag.replace(/party\s*[123]/gi, ''));
    const aliases: Record<string, string> = {
      fullname: 'Name',
      age: 'Age',
      dateofbirth: 'Dob',
      occupation: 'Occupation',
      houseno: 'HNo',
      locality: 'Locality',
      village: 'Village',
      mandal: 'Mandal',
      district: 'District',
      state: 'State',
      pincode: 'PinCode',
      aadhaarno: 'Aadhaar',
      cellno: 'Mobile',
      pan: 'Pan',
    };
    if (key === 'relation')
      return [values.executantRelation, values.executantRelativeName].filter(Boolean).join(' ');
    const suffix = aliases[key];
    if (!suffix) return globalValue(tag);
    const value = values['executant' + suffix] || '';
    if (suffix === 'Dob') return deedDate(value);
    if (suffix === 'Aadhaar') return deedAadhaar(value);
    if (suffix === 'Mobile') return deedMobile(value);
    return value;
  }
  const partyName = (id: string) => rawParties.find(party => party.id === id)?.values.executantName || '[paying partitioner not specified]';
  const cashWording = (scheduleIndex: number) => {
    const schedule = data.schedules[scheduleIndex];
    const cash = schedule.cashSettlement;
    const recipient = partyName(schedule.partitionerId);
    const payers = cash?.payerIds.length ? join(cash.payerIds.map(partyName)) : '[paying partitioner not specified]';
    const sum = amount(valuation.totals[scheduleIndex].paise) || '[amount not specified]';
    const method = cash?.method ? ` by ${cash.method}` : ' [payment method not specified]';
    const reference = cash?.reference ? `, reference ${cash.reference}` : '';
    const date = cash?.date ? deedDate(cash.date) : '';
    const payment = cash?.status === 'paid'
      ? `${recipient} acknowledges receipt of Rs.${sum}/- from ${payers}${method}${reference}${date ? ` on ${date}` : ' [payment date not specified]'}.`
      : cash?.status === 'payable'
        ? `Rs.${sum}/- is payable by ${payers} to ${recipient}${method}${reference}${date ? ` on or before ${date}` : ''}. Receipt is not acknowledged under this deed.`
        : `Rs.${sum}/- is allotted to ${recipient} in money. [Payment status not specified; receipt is not acknowledged.]`;
    return `${payment} This amount is allotted in settlement of ${recipient}'s share in this partition under Schedule “${partitionScheduleLetter(scheduleIndex)}”. No immovable property is allotted to ${recipient} under this deed.`;
  };
  let currentFloor: StructureDetail | undefined;
  function partValue(tag: string, id: string, mapped?: Record<string, string>): string | undefined {
    const item = byId.get(id);
    if (!item) return '';
    const values = { ...item.merge.values, ...mapped };
    const key = normalized(tag);
    const record = item.record.values;
    if (key === 'partitionudssquaremetres') {
      const uds = Number((record.udsSqYards || '').replace(/,/g, ''));
      return record.udsSqYards?.trim() && Number.isFinite(uds) && uds >= 0
        ? String(Math.round(uds * 0.836127 * 100) / 100) : '';
    }
    if (key === 'nearadjacent')
      return record.nearHNo ? (/adjacent/i.test(record.nearAdjacent || '') ? 'adjacent' : 'near') : '';
    if (key === 'propertytaxreceiptdate') return values['Tax Paid Date'] || '';
    const floors = (item.merge.structureDetails?.rows || []).filter((row) => !isCompoundWall(row));
    const walls = (item.merge.structureDetails?.rows || []).filter(isCompoundWall);
    if (key === 'flooramount') return '';
    if (key === 'totalplintharea')
      return floors.length
        ? String(floors.reduce((total, row) => total + Number(row.builtUpAreaSqFt || 0), 0))
        : '';
    if (key === 'floornumber') return currentFloor?.floorNo || '';
    if (key === 'floorarea') return currentFloor?.builtUpAreaSqFt || '';
    if (key === 'rooftype')
      return (
        currentFloor?.customStructureType ||
        currentFloor?.structureType ||
        record.roofMaterial ||
        ''
      );
    if (key === 'measurement' || key === 'compoundwalllength')
      return walls
        .map((row) => row.runningFeet)
        .filter(Boolean)
        .join(', ');
    if (key.startsWith('floordetails'))
      return floors
        .map(
          (row) =>
            `${row.floorNo} ${row.customStructureType || row.structureType || record.roofMaterial || ''} ${row.builtUpAreaSqFt} sq.fts`,
        )
        .join(', ');
    if (key === 'optionalcompoundwall') return walls.length ? 'Compound wall' : '';
    if (key.startsWith('consistingof')) return floors.length ? tag : '';
    if (key.startsWith('compoundwall') || /^&?\s*compound wall/i.test(tag))
      return walls.length ? tag.replace(/^&/, '& ') : '';
    if (key === 'insurveynos' || key === 'surveynos')
      return record.surveyNo ? 'in Survey No/s.' : '';
    if (key === 'inplotno') return record.plotNo ? 'in plot no.' : '';
    if (/^Rs\.[\d,./-]*$/.test(tag)) return tag === 'Rs./-' ? '' : tag;
    if (key === 'typeofstructure') return record.constructionDescription || '';
    const exact = Object.entries(values).find(([name]) => normalized(name) === key);
    if (key === 'marketofvaluers') return formatDeedAmount(record.partitionDeclaredValue || '');
    if (exact?.[1]) return exact[1];
    const field = propertyAliases[key];
    if (field) {
      const definition = ALL_FIELDS.find((value) => value.id === field);
      const placeholders = definition?.ph
        ? Array.isArray(definition.ph)
          ? definition.ph
          : [definition.ph]
        : [];
      const raw = normalizePropertyPlaceName(
        field,
        placeholders.map((name) => values[name]).find(Boolean) || record[field] || '',
      );
      return field === 'partitionDeclaredValue' || definition?.type === 'money'
        ? formatDeedAmount(raw)
        : raw;
    }
    if (key === 'inshapesofcash' || key === 'intheshapeofcash') return '';
    if (key === 'subjecthouseno') return record.bearingHNo || '';
    return exact?.[1] ?? globalValue(tag);
  }
  const identity = nodes.find((_, index) => words[index].includes('<PARTY 1 FULL NAME>'));
  if (!identity) throw Error('Partition reference is missing its repeatable party identity.');
  const titleStart = words.findIndex((text) => text.startsWith('Registered Deed:'));
  const titleEnd = words.findIndex((text) => text.startsWith('WHEREAS the parties to this deed'));
  if (titleStart < 0 || titleEnd < 0)
    throw Error('Partition reference title-record block is missing.');
  const titleNodes = nodes.slice(titleStart, titleEnd);
  function titles(id: string) {
    const merge = byId.get(id)?.merge;
    if (!merge) return '';
    return titleNodes
      .map((node) => {
        const text = textOf(node);
        if (text.startsWith('Tax/Assessment')) {
          const values = byId.get(id)!.record.values;
          const pairs = parsePropertyHousePtinPairs(values.housePtinPairs || '') || [
            { houseNo: values.bearingHNo || '', ptin: values.bltNo || '' },
          ];
          return pairs
            .filter((pair) => pair.houseNo || pair.ptin)
            .map((pair) => {
              let paragraph = node;
              if (!pair.ptin)
                paragraph = replaceRunText(
                  paragraph,
                  /under Assessment No\.<P\.T\.I\.No\.Schedule A Part 1>\s*/g,
                  () => '',
                );
              if (!pair.houseNo)
                paragraph = replaceRunText(
                  paragraph,
                  /\s*bearing H\.No\.<Subject House No\.Schedule A Part 1>/g,
                  () => '',
                );
              return bind(paragraph, (tag) =>
                normalized(tag) === 'ptino'
                  ? pair.ptin
                  : normalized(tag) === 'subjecthouseno'
                    ? pair.houseNo
                    : partValue(tag, id, merge.values),
              );
            })
            .join('');
        }
        let records: Record<string, string>[] = [];
        if (text.startsWith('Registered Deed:')) records = merge.titleLinkRecords || [];
        else if (text.startsWith('Rectification Deed:'))
          records = merge.amendmentRecords?.rectification || [];
        else if (text.startsWith('Supplemental Deed:'))
          records = merge.amendmentRecords?.supplemental || [];
        else {
          const kind = (Object.keys(ENCLOSURE_RECITALS) as EnclosureRecitalKind[]).find((key) =>
            ENCLOSURE_RECITALS[key].test(text),
          );
          if (kind) records = merge.enclosureRecords?.[kind] || [];
          else if (text.startsWith('Tax/Assessment'))
            records = [merge.values].filter(
              (values) => values['P.T.I.No.'] || values['Bearing H.No.'],
            );
          else return text.trim() ? bind(node, (tag) => partValue(tag, id, merge.titleValues)) : '';
        }
        return records
          .map((record) => {
            const paragraph =
              record['Link Authority'] === 'Tahsildar & Joint Sub-Registrar Office'
                ? replaceRunText(node, /Sub-Registrar(?=,)/g, () => 'Tahsildar & Jt. Sub-Registrar')
                : node;
            return bind(paragraph, (tag) => partValue(tag, id, record));
          })
          .join('');
      })
      .join('');
  }
  let output = '';
  for (let index = 0; index < heading; index++) {
    const text = words[index];
    if (/^Schedule [“"]A[”"] Value/.test(text.trim())) {
      output += data.schedules
        .map((_, number) =>
          replaceRunText(
            bind(nodes[index], (tag) =>
              /Schedule A Value/i.test(tag)
                ? amount(valuation.totals[number].paise)
                : globalValue(tag),
            ),
            /Schedule “A”/g,
            () => 'Schedule “' + partitionScheduleLetter(number) + '”',
          ),
        )
        .join('');
    } else if (/^Schedule [“"][BC][”"] Value/.test(text.trim())) continue;
    else if (index === nodes.findIndex((node) => node === identity)) {
      const and = nodes.find((_, index) => words[index].trim() === 'AND') || '';
      output += parties
        .map((_, number) => {
          let paragraph = replaceRunText(identity, /\b1(?=st Party)/g, () => String(number + 1));
          paragraph = replaceRunText(paragraph, /(?<=\d)st(?= Party)/g, () =>
            ordinal(number + 1).replace(/^\d+/, ''),
          );
          return (
            (number > 0 && number === parties.length - 1 ? and : '') +
            bind(paragraph, (tag) => partyValue(tag, number))
          );
        })
        .join('');
    } else if (/PARTY [23] FULL NAME/.test(text) || text.trim() === 'AND') continue;
    else if (index === titleStart) {
      output += data.schedules
        .flatMap((schedule) => isCashSchedule(schedule) ? [] : schedule.partIds)
        .map(titles)
        .join('');
      index = titleEnd - 1;
    } else if (text.includes('The property mentioned in the schedule “A”'))
      output += replaceRunText(
        nodes[index],
        /[\s\S]+/,
        () => data.schedules.some(isCashSchedule)
          ? data.schedules.map((schedule, number) => isCashSchedule(schedule)
              ? cashWording(number)
              : `The property mentioned in the schedule “${partitionScheduleLetter(number)}” is allotted to the share of ${partyLabels[number]}.`).join(' ')
          :
          join(
            data.schedules.map(
              (schedule, number) => isCashSchedule(schedule)
                ? cashWording(number)
                : `The property mentioned in the schedule “${partitionScheduleLetter(number)}” is allotted to the share of ${partyLabels[number]}`,
            ),
          ) + '.',
      );
    else if (data.schedules.some(isCashSchedule) && text.includes('The parties shall hold possess'))
      output += replaceRunText(nodes[index], /[\s\S]+/, () => 'The partitioners receiving immovable property shall hold, possess and enjoy their respective property allotments in severalty, absolutely and to the exclusion of each other, without any claim, demand or interruption whatsoever. The cash allotments are governed by their respective settlement particulars.');
    else if (text.startsWith('This Partition Deed is drawn'))
      output += replaceRunText(
        nodes[index],
        /[\s\S]+/,
        () =>
          `This Partition Deed is drawn and registered in (${documentSets.length}) sets i.e. ${join(custodyGroups.map(group => `${group.count} ${group.description} ${group.count === 1 ? 'set' : 'sets'}`))} and ${join(custodyGroups.map(group => `the ${group.count} ${group.description} ${group.count === 1 ? 'set will' : 'sets will'} be retained by party no.${group.partyIndex + 1}`))} each of the document will be treated as original to the extent of ${data.schedules.some(isCashSchedule) ? 'their respective allotments under this deed' : 'their share of property allotted to them'}.`,
      );
    else {
      let paragraph = replaceRunText(nodes[index], /1st party, 2nd party & 3rd party/g, () =>
        join(partyLabels),
      );
      paragraph = replaceRunText(
        paragraph,
        /schedules ‘A’, ‘B’ & ‘C’/g,
        () => 'schedules ' + schedulesText,
      );
      output += bind(paragraph, globalValue);
    }
  }
  for (const [scheduleIndex, schedule] of data.schedules.entries()) {
    let scheduleHeading = bind(nodes[heading], (tag) =>
      normalized(tag) === 'intheshapeofcash' ? (isCashSchedule(schedule) ? ' in the shape of Cash' : '') : /Schedule A Total Value/i.test(tag)
        ? amount(valuation.totals[scheduleIndex].paise)
        : partyValue(tag, scheduleIndex),
    );
    scheduleHeading = replaceRunText(
      scheduleHeading,
      /SCHEDULE “A”/g,
      () => 'SCHEDULE “' + partitionScheduleLetter(scheduleIndex) + '”',
    );
    scheduleHeading = replaceRunText(
      scheduleHeading,
      /1st party/g,
      () => partyLabels[scheduleIndex],
    );
    output += scheduleHeading;
    if (isCashSchedule(schedule)) {
      output += bind(replaceRunText(nodes[heading], /[\s\S]+/, () => '<Partition Cash Settlement>'), tag => tag === 'Partition Cash Settlement' ? cashWording(scheduleIndex) : globalValue(tag));
      continue;
    }
    for (const [partIndex, id] of schedule.partIds.entries()) {
      const item = byId.get(id);
      if (!item) continue;
      const r = item.record;
      const flat = r.category === 'Flat';
      const semi = /semi/i.test(flat ? r.values.flatStage : r.values.houseStage || '');
      const branchName = flat
        ? semi
          ? 'SEMI FINISHED FLAT'
          : 'FINISHED FLAT'
        : r.category === 'Residential'
          ? semi
            ? 'SEMI FINISHED HOUSE'
            : 'FINISHED HOUSE'
          : (
              {
                'Open Place': 'OPEN PLACE',
                'Vacant Plot': 'OPEN PLOT',
                'Part open place': 'PART OPEN PLACE',
                Demolished: 'DEMOLISHED HOUSE',
              } as Record<string, string>
            )[r.category];
      const branch = branches.findIndex((index) => words[index].includes('<' + branchName + '>'));
      if (branch < 0)
        throw Error('Choose a Partition property type supported by the supplied source.');
      let block = nodes.slice(branches[branch] + 1, branches[branch + 1] || declaration).join('');
      // PAR-06: evaluate the source's conditional heading within this schedule only.
      block = block.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
        if (!/PART\s*\(1\)/.test(textOf(paragraph))) return paragraph;
        if (schedule.partIds.length === 1) return '';
        paragraph = replaceRunText(paragraph, /\[IF Schedule Part Count > 1\]\s*|\s*\[END IF\]/g, () => '');
        // Apply the approved alignment to older compatible/custom sources too.
        paragraph = paragraph.replace(/<w:jc\b[^>]*\/>/g, '');
        return /<w:pPr\b[^>]*>/.test(paragraph)
          ? paragraph.replace(/<w:pPr\b[^>]*>/, (opening) => opening + '<w:jc w:val="left"/>')
          : paragraph.replace(/<w:p\b[^>]*>/, (opening) => opening + '<w:pPr><w:jc w:val="left"/></w:pPr>');
      });
      const partBindings = { ...item.merge.values, ...item.merge.titleValues };
      if (r.category.toLowerCase().includes('flat')) {
        const uds = Number((r.values.udsSqYards || '').replace(/,/g, ''));
        const metres = r.values.udsSqYards?.trim() && Number.isFinite(uds) && uds >= 0
          ? String(Math.round(uds * 0.836127 * 100) / 100)
          : '';
        partBindings['Partition UDS Square Metres'] = metres;
      }
      for (const key of Object.keys(partBindings)) {
        if (normalized(key) === 'marketofvaluers')
          partBindings[key] = r.values.partitionDeclaredValue || '';
      }
      block = block.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
        if (r.category.toLowerCase().includes('flat'))
          paragraph = replaceRunText(paragraph, /<Extent in Sq\.Meters Schedule A Part 1>/g,
            () => '<Partition UDS Square Metres>');
        paragraph = replaceRunText(
          paragraph,
          /<Near\s*\/\s*Adjacent>\s*House No\./gi,
          () => '<Near/Adjacent> H.No.',
        );
        paragraph = replaceRunText(
          paragraph,
          /<& plot no\/s>\.\s*<Schedule A Part 1 Survey Numbers>/g,
          () => (r.values.plotNo ? '& plot no/s. <Plot No. Schedule A Part 1>' : ''),
        );
        if (r.category === 'Demolished' || r.category === 'Part open place') {
          paragraph = replaceRunText(
            paragraph,
            /<Schedule A Part 1 Nearby House Number>/g,
            () => '<Bearing H.No. Schedule A Part 1>',
          );
        }
        if (!r.values.partitionLocalBodyName) {
          paragraph = replaceRunText(
            paragraph,
            /,\s*<Schedule A Part 1 Local Body Name>/g,
            () => '',
          );
        }
        if (!r.values.nearHNo) {
          paragraph = replaceRunText(
            paragraph,
            /situated\s*<Near\s*\/\s*Adjacent>\s*H\.?(?:ouse)?\s*No\.?\s*<[^<>]+>\s*of/gi,
            () => 'situated at ',
          );
        }
        return replaceRunText(paragraph, /<([^<>]+)>/g, (match) => {
          const key = normalized(match[1]);
          const exact = Object.keys(partBindings).find((name) => normalized(name) === key);
          if (exact) return '<' + exact + '>';
          const field = ALL_FIELDS.find((field) => field.id === propertyAliases[key]);
          const placeholder = Array.isArray(field?.ph) ? field.ph[0] : field?.ph;
          return placeholder ? '<' + placeholder + '>' : match[0];
        });
      });
      block = omitBlankScheduleFields(block, partBindings);
      block = block.replace(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g, (row) => {
        const text = textOf(row);
        if (!text.includes('<Floor Number')) {
          const tags = [...text.matchAll(/<([^<>]+)>/g)].map((match) => match[1]);
          return tags.length && tags.every((tag) => !partValue(tag, id, item.merge.titleValues))
            ? ''
            : row;
        }
        const floors =
          item.merge.structureDetails?.rows.filter((row) => !isCompoundWall(row)) || [];
        return floors
          .map((floor) => {
            currentFloor = floor;
            const rendered = bind(row, (tag) => partValue(tag, id, item.merge.titleValues));
            currentFloor = undefined;
            return rendered;
          })
          .join('');
      });
      block = block.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
        paragraph = replaceRunText(
          paragraph,
          /<Near\/Adjacent> House No\./g,
          () => '<Near/Adjacent> H.No.',
        );
        paragraph = replaceRunText(
          paragraph,
          /<& plot no\/s>\.\s*<Schedule A Part 1 Survey Numbers>/g,
          () => (r.values.plotNo ? '& plot no/s. <Plot No. Schedule A Part 1>' : ''),
        );
        paragraph = replaceRunText(
          paragraph,
          /(?:bearing H\.No\.|Pin Code:|Registration Sub-District:|Registration District:)\s*<([^<>]+)>/g,
          (match) => (partValue(match[1], id, item.merge.titleValues) ? match[0] : ''),
        );
        if (textOf(paragraph).startsWith('Boundaries of Apartment'))
          return replaceRunText(
            paragraph,
            /<Schedule A Part 1>/g,
            () => '<Apartment Complex Name Schedule A Part 1>',
          );
        if (r.category === 'Demolished' || r.category === 'Part open place')
          return replaceRunText(
            paragraph,
            /<Schedule A Part 1 Nearby House Number>/g,
            () => '<Bearing H.No. Schedule A Part 1>',
          );
        return paragraph;
      });
      block = block.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) =>
        replaceRunText(paragraph, /<in plot nos\.|<& Survey No\./g, (match) =>
          match[0].includes('plot')
            ? r.values.plotNo
              ? 'in plot nos.'
              : ''
            : r.values.surveyNo
              ? '& Survey No.'
              : '',
        ),
      );
      output += bind(block, (tag) =>
        /^Schedule A Part 1$/i.test(tag)
          ? formatDeedAmount(r.values.partitionDeclaredValue || '')
          : partValue(tag, id, item.merge.titleValues),
      ).replace(/PART \(1\)/g, 'PART (' + (partIndex + 1) + ')');
    }
  }
  const signatureStart = words.findIndex((text) => /^IN WITNESS WHEREOF/.test(text.trim()));
  const witnessEnd = words.reduce((last, text, index) => (text.trim() === '2.' ? index : last), -1);
  output += nodes
    .slice(declaration)
    .map((node, offset) => {
      const index = declaration + offset;
      if (index < signatureStart || index > witnessEnd || !/^<w:p\b/.test(node)) return node;
      const properties = '<w:keepLines/>' + (index < witnessEnd ? '<w:keepNext/>' : '');
      node = node.replace(/<w:keep(?:Next|Lines)\b[^>]*\/>/g, '');
      if (/<w:pPr\b[^>]*\/>/.test(node))
        return node.replace(/<w:pPr\b[^>]*\/>/, '<w:pPr>' + properties + '</w:pPr>');
      if (/<w:pPr\b[^>]*>/.test(node)) return node.replace(/(<w:pPr\b[^>]*>)/, '$1' + properties);
      return node.replace(/(<w:p\b[^>]*>)/, '$1<w:pPr>' + properties + '</w:pPr>');
    })
    .join('');
  // Insert facts only after all template controls have been resolved. Literal
  // angle brackets in identifiers and quotations remain entered facts.
  const expand = (marker: string): string =>
    (insertedValues.get(marker) || '').replace(markerPattern, expand);
  output = output.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) =>
    replaceRunText(paragraph, markerPattern, (match) => expand(match[0])),
  );
  const bodyOpen = original.indexOf('>', original.indexOf('<w:body')) + 1;
  const final = ensureStampPaperSpace(
    original.slice(0, bodyOpen) + output + original.slice(original.indexOf('</w:body>')),
    state.form.stampPaperMargin,
    state.form.stampPaperCount,
  );
  if (unmapped.size)
    throw Error('Partition source contains unsupported placeholders: ' + [...unmapped].join(', '));
  document.data = new TextEncoder().encode(final);
  return {
    blob: new Blob([(await writeZip(entries)) as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }),
    missing: [...missing],
    unmapped: [...unmapped],
  };
}
