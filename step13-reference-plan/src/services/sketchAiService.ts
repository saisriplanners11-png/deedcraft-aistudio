import { accountFetch } from '../../../account';
import { withPlanDocumentProperty, type PlanDocumentScope } from '../../../plan-document-input';
import { PlanDocument, BoundaryDimensions, PropertyDetails, RoadSideOption, PartyDetails, GpaPersonDetails } from '../types';
import { parseDimension, calculateSqMtrs } from '../utils/dimensionUtils';

export interface PartyExtract {
  partyType?: PartyDetails['partyType'] | string;
  sharePercentage?: string;
  name?: string;
  relation?: string;
  relativeName?: string;
  age?: string;
  occupation?: string;
  address?: string;
  representativeType?: string;
  representativeName?: string;
  representativeRelation?: string;
  representativeRelativeName?: string;
  representativeAge?: string;
  representativeOccupation?: string;
  representativeAddress?: string;
  gpaDocDetails?: string;
  additionalPrincipals?: GpaPersonDetails[];
  additionalAttorneys?: GpaPersonDetails[];
  additionalMinors?: GpaPersonDetails[];
  additionalGuardians?: GpaPersonDetails[];
  additionalEntities?: GpaPersonDetails[];
  additionalRepresentatives?: GpaPersonDetails[];
  companyRegNo?: string;
  additionalDetails?: string;
}

type CanonicalPartyType =
  | 'individual'
  | 'minor'
  | 'firm'
  | 'society'
  | 'company'
  | 'others_huf'
  | 'guardian'
  | 'confirming_party'
  | 'consenting_party'
  | 'legal_heir'
  | 'principal'
  | 'attorney';

const cleanAgeValue = (val?: string | number | null): string => {
  if (val === undefined || val === null) return '';
  const str = String(val).trim();
  const digits = str.match(/\d+/);
  return digits ? digits[0] : str;
};

const normalizeRelationOption = (
  val: string | undefined,
  allowed: string[],
  fallback: string = 'S/o'
): string => {
  const v = (val || '').trim().toLowerCase();
  if (v.includes('w/o') || v.includes('wife')) {
    return allowed.includes('W/o') ? 'W/o' : fallback;
  }
  if (v.includes('d/o') || v.includes('daughter')) {
    return allowed.includes('D/o') ? 'D/o' : fallback;
  }
  if (v.includes('c/o') || v.includes('care')) {
    return allowed.includes('C/o') ? 'C/o' : fallback;
  }
  if (v.includes('rep')) {
    return allowed.includes('Rep. by') ? 'Rep. by' : fallback;
  }
  if (v.includes('s/o') || v.includes('son')) {
    return allowed.includes('S/o') ? 'S/o' : fallback;
  }
  const exact = allowed.find((opt) => opt.toLowerCase() === v);
  return exact || fallback;
};

const pickOption = (val: string | undefined, rules: Array<[RegExp, string]>, fallback: string): string => {
  const raw = (val || '').trim();
  if (!raw) return fallback;
  for (const [regex, target] of rules) {
    if (regex.test(raw)) return target;
  }
  return fallback;
};

const normalizeDetectedPartyType = (raw: PartyExtract): CanonicalPartyType => {
  const rawType = (raw.partyType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  if (rawType === 'gpa_attorney' || rawType === 'attorney' || rawType === 'agent' || rawType === 'gpa_holder' || rawType === 'attorney_agent') {
    return 'attorney';
  }
  if (rawType === 'principal' || rawType === 'gpa_principal' || rawType === 'principal_owner') {
    return 'principal';
  }
  if (rawType === 'minor_guardian' || rawType === 'minor') {
    return 'minor';
  }
  if (rawType === 'firm' || rawType === 'llp' || rawType === 'partnership' || rawType === 'firm_llp') {
    return 'firm';
  }
  if (rawType === 'society' || rawType === 'association' || rawType === 'trust' || rawType === 'society_association') {
    return 'society';
  }
  if (rawType === 'company' || rawType === 'pvt_ltd' || rawType === 'private_limited' || rawType === 'limited') {
    return 'company';
  }
  if (rawType === 'others_huf' || rawType === 'huf' || rawType === 'others') {
    return 'others_huf';
  }
  if (rawType === 'guardian') return 'guardian';
  if (rawType === 'confirming_party' || rawType === 'confirming') return 'confirming_party';
  if (rawType === 'consenting_party' || rawType === 'consenting') return 'consenting_party';
  if (rawType === 'legal_heir' || rawType === 'heir') return 'individual';

  // Fallback heuristic inference ONLY when partyType was omitted or ambiguous
  if (!rawType || rawType === 'individual') {
    const nameStr = (raw.name || '').toUpperCase();
    const repTypeStr = (raw.representativeType || '').toUpperCase();
    const gpaStr = (raw.gpaDocDetails || '').toUpperCase();
    const hasGpaExtra = Boolean(raw.additionalPrincipals?.length || raw.additionalAttorneys?.length);
    const hasMinorExtra = Boolean(raw.additionalMinors?.length || raw.additionalGuardians?.length);

    if (raw.gpaDocDetails?.trim() || hasGpaExtra || /GPA|POWER OF ATTORNEY|SPA/i.test(`${repTypeStr} ${gpaStr}`)) {
      return /HOLDER|AGENT/i.test(repTypeStr) ? 'attorney' : 'principal';
    }
    if (hasMinorExtra) {
      return 'minor';
    }
    if (/PVT\.?\s*LTD|PRIVATE\s+LIMITED|LIMITED/i.test(nameStr) || /DIRECTOR/i.test(repTypeStr)) {
      return 'company';
    }
    if (/SOCIETY|ASSOCIATION|TRUST|FOUNDATION/i.test(nameStr) || /PRESIDENT|SECRETARY|TREASURER|TRUSTEE/i.test(repTypeStr)) {
      return 'society';
    }
    if (/\bHUF\b/i.test(nameStr) || /KARTA/i.test(repTypeStr)) {
      return 'others_huf';
    }
    if (/PARTNER/i.test(repTypeStr) || (/\bM\/S\.?\b/i.test(nameStr) && !/LIMITED/i.test(nameStr))) {
      return 'firm';
    }
    if (/MINOR/i.test(nameStr) || /GUARDIAN/i.test(repTypeStr)) {
      return 'minor';
    }
    if (/LEGAL HEIR|SUCCESSOR/i.test(repTypeStr)) {
      return 'individual';
    }
    if (/CONFIRMING/i.test(repTypeStr)) {
      return 'confirming_party';
    }
    if (/CONSENTING|NOC/i.test(repTypeStr)) {
      return 'consenting_party';
    }
  }

  return 'individual';
};

export const extractVillageNameOnly = (rawAddress?: string | null): string => {
  if (!rawAddress) return '';
  let text = String(rawAddress).trim();
  if (!text) return '';

  // Remove leading residential prefixes
  text = text.replace(/^(?:R\/O\.?|RESIDING\s+AT|RESIDENCE\s*:?|ADDRESS\s*:?|నివాసము\s*:?)\s*/gi, '').trim();

  // Remove trailing pincodes like "- 505302" or ", 505302"
  text = text.replace(/[-,\s]+\b\d{6}\b\.?$/g, '').trim();

  const segments = text
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return '';

  // 1. Direct explicit village/town marker (e.g., "SIRCILLA VILLAGE", "VEMULAWADA (V)", "Kondapur v/o Mustabad Mandal")
  const stripLeadingAddressParts = (val: string) =>
    val
      .replace(/^(?:H\.?\s*NO\.?|D\.?\s*NO\.?|FLAT\s*NO\.?|PLOT\s*NO\.?)\s*[0-9A-Za-z\-/]+[\s,.-]*/i, '')
      .replace(/^.*?\b(?:NAGAR|COLONY|STREET|ROAD|BAZAR|BAZAAR|WARD|SECTOR|BLOCK)\b[\s,.-]*/i, '')
      .trim();

  for (const seg of segments) {
    const voMatch = seg.match(/^(.+?)\s+\bV\/O\b/i);
    if (voMatch && voMatch[1]) {
      const candidate = stripLeadingAddressParts(voMatch[1]);
      if (candidate && !/^\d[\d\-/]*$/.test(candidate)) {
        return candidate;
      }
    }

    const explicitMatch = seg.match(
      /^(.+?)\s*(?:\(\s*V\s*\)|\bVILLAGE\b|\bVLG\.?\b|\bGRAMAM\b|\bTOWN\b|\bPROPER\b|గ్రామం|గ్రామము|పట్టణం)(?:\s*(?:&|AND)\s*(?:\bMANDAL\b|\bMDL\.?\b|\(\s*M\s*\)|మండలం))?\.?$/i
    );
    if (explicitMatch && explicitMatch[1]) {
      const candidate = stripLeadingAddressParts(explicitMatch[1]);
      if (candidate && !/^\d[\d\-/]*$/.test(candidate)) {
        return candidate;
      }
    }

    const prefixMatch = seg.match(/^(?:\bV\/O\b|\bVILLAGE\s*:?|\(\s*V\s*\)\s*:?)\s*(.+)$/i);
    if (prefixMatch && prefixMatch[1]) {
      return prefixMatch[1].trim();
    }
  }

  // 2. Filter out house numbers, colonies/nagars/streets, mandals, districts, states, pincodes
  const isNonVillageSegment = (seg: string): boolean => {
    const s = seg.trim();
    if (!s) return true;
    if (/^(?:H\.?\s*NO\.?|D\.?\s*NO\.?|DOOR\s*NO\.?|PLOT\s*NO\.?|FLAT\s*NO\.?|SY\.?\s*NO\.?|SURVEY\s*NO\.?|WARD\s*NO\.?|HOUSE\s*NO\.?|ఇంటి\s*నం\.?)/i.test(s)) {
      return true;
    }
    if (/^\d[\d\s\-/.,A-Za-z]{0,12}$/.test(s) && /\d/.test(s)) {
      return true;
    }
    if (/(?:\bMANDAL\b|\bMDL\.?\b|\(\s*M\s*\)|\bDISTRICT\b|\bDIST\.?\b|\(\s*D\s*\)|\bSTATE\b|\bTELANGANA\b|\bANDHRA\s+PRADESH\b|\bT\.?S\.?\b|\bA\.?P\.?\b|\bPIN\b|మండలం|మండలము|జిల్లా)/i.test(s)) {
      return true;
    }
    if (/(?:\bNAGAR\b|\bCOLONY\b|\bSTREET\b|\bSTR\.?\b|\bROAD\b|\bRD\.?\b|\bLANE\b|\bBYLANE\b|\bCHOWK\b|\bBAZAR\b|\bBAZAAR\b|\bWARD\b|\bSECTOR\b|\bPHASE\b|\bBLOCK\b|\bENCLAVE\b|\bAPARTMENT\b|\bAPT\.?\b|\bTOWERS\b|\bRESIDENCY\b|\bNILAYAM\b|\bEXTENSION\b|\bLAYOUT\b|\bNEAR\b|\bOPP\.?\b|\bBESIDE\b|\bBEHIND\b|నగర్|కాలనీ|వీధి|రోడ్డు)/i.test(s)) {
      return true;
    }
    return false;
  };

  const candidates = segments.filter((seg) => !isNonVillageSegment(seg));
  if (candidates.length > 0) {
    return candidates[0]
      .replace(/\s*(?:\(\s*V\s*\)|\bVILLAGE\b|\bVLG\.?\b|\bTOWN\b)$/i, '')
      .trim();
  }

  // 3. Fallback: strip Mandal suffix if the village and mandal share the same name (e.g. "SIRCILLA MANDAL")
  for (const seg of segments) {
    if (/(?:\bMANDAL\b|\bMDL\.?\b|\(\s*M\s*\)|మండలం)/i.test(seg)) {
      const stripped = seg
        .replace(/\s*(?:&|AND)?\s*(?:\bMANDAL\b|\bMDL\.?\b|\(\s*M\s*\)|మండలం).*$/i, '')
        .trim();
      if (stripped) return stripped;
    }
  }

  return segments[segments.length - 1];
};

export const extractGpaDocNoOnly = (rawDocDetails?: string | null): string => {
  if (!rawDocDetails) return '';
  const text = String(rawDocDetails).trim();
  if (!text) return '';

  // Match "DOC NO. 789 OF 2022" or "DOCUMENT NO. 8484 OF 2025" -> "8484/2025"
  const ofYearMatch = text.match(
    /(?:DOCUMENT|DOC|G\.?P\.?A\.?|S\.?P\.?A\.?)\s*(?:NO\.?|NUMBER)?\s*[:.#\-]?\s*(\d{1,6})\s+OF\s+(\d{4})\b/i
  );
  if (ofYearMatch) {
    return `${ofYearMatch[1]}/${ofYearMatch[2]}`;
  }

  // Match explicit "DOCUMENT NO.8484/2025" or "DOC NO. 1234/2023" or "GPA NO. 456/2024"
  const docNoMatch = text.match(
    /(?:DOCUMENT|DOC|G\.?P\.?A\.?|S\.?P\.?A\.?)\s*(?:NO\.?|NUMBER)\s*[:.#\-]?\s*(\d{1,6}(?:\s*[/\-]\s*\d{2,4})?)/i
  );
  if (docNoMatch && docNoMatch[1]) {
    return docNoMatch[1].replace(/\s+/g, '');
  }

  // Strip dates (DATED: 29-10-2025, dt. 10/05/2024) and SRO/Sub-Registrar tails before fallback matching
  const withoutDatesOrSro = text
    .replace(/\b(?:DATED|DT\.?)\s*[:.]?\s*[^,;]+/gi, '')
    .replace(/\b(?:OF\s+)?(?:SUB[-\s]?REGISTRAR|S\.?R\.?O\.?|JOINT\s+SUB)[^,;]*/gi, '')
    .replace(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g, '')
    .trim();

  // Match "8484/2025" or "1234-2023"
  const slashYearMatch = withoutDatesOrSro.match(/\b(\d{1,6}\s*[/\-]\s*\d{4})\b/);
  if (slashYearMatch && slashYearMatch[1]) {
    return slashYearMatch[1].replace(/\s+/g, '');
  }

  // Match generic "NO. 8484/2025" or "NO. 8484"
  const genericNoMatch = withoutDatesOrSro.match(/\bNO\.?\s*[:.#\-]?\s*(\d{1,6}(?:\s*[/\-]\s*\d{2,4})?)/i);
  if (genericNoMatch && genericNoMatch[1]) {
    return genericNoMatch[1].replace(/\s+/g, '');
  }

  // Fallback to standalone digits if present
  const digitsMatch = withoutDatesOrSro.match(/\b(\d{1,6})\b/);
  if (digitsMatch && digitsMatch[1]) {
    return digitsMatch[1];
  }

  return text;
};

const sanitizeGpaSubList = (
  items: GpaPersonDetails[] | undefined,
  includeCapacity: boolean = false
): GpaPersonDetails[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && (item.name?.trim() || item.relativeName?.trim()))
    .map((item) => ({
      name: (item.name || '').trim(),
      relation: normalizeRelationOption(item.relation, ['S/o', 'W/o', 'D/o'], 'S/o'),
      relativeName: (item.relativeName || '').trim(),
      age: cleanAgeValue(item.age),
      address: extractVillageNameOnly(item.address),
      ...(includeCapacity
        ? {
            capacity: pickOption(
              item.capacity,
              [
                [/special|spa/i, 'Special Power of Attorney (SPA) Holder'],
                [/authorized\s*agent/i, 'Authorized Agent'],
              ],
              'General Power of Attorney (GPA) Holder'
            ),
          }
        : {}),
    }));
};

const GUARDIAN_TITLE_RULES: Array<[RegExp, string]> = [
  [/adoptive.*father/i, 'Adoptive Father & Natural Guardian'],
  [/adoptive.*mother/i, 'Adoptive Mother & Natural Guardian'],
  [/step[-\s]*father/i, 'Step-Father & Guardian'],
  [/step[-\s]*mother/i, 'Step-Mother & Guardian'],
  [/paternal.*grandfather/i, 'Guardian & Paternal Grandfather'],
  [/paternal.*grandmother/i, 'Guardian & Paternal Grandmother'],
  [/maternal.*grandfather/i, 'Guardian & Maternal Grandfather'],
  [/maternal.*grandmother/i, 'Guardian & Maternal Grandmother'],
  [/grandfather/i, 'Guardian & Paternal Grandfather'],
  [/grandmother/i, 'Guardian & Paternal Grandmother'],
  [/brother/i, 'Guardian & Elder Brother'],
  [/sister/i, 'Guardian & Elder Sister'],
  [/maternal.*uncle/i, 'Guardian & Maternal Uncle'],
  [/uncle/i, 'Guardian & Paternal Uncle'],
  [/maternal.*aunt/i, 'Guardian & Maternal Aunt'],
  [/aunt/i, 'Guardian & Paternal Aunt'],
  [/spouse|husband|wife/i, 'Guardian & Spouse'],
  [/next\s*friend/i, 'Next Friend & Guardian'],
  [/testamentary/i, 'Testamentary Guardian'],
  [/de\s*facto/i, 'De Facto Guardian'],
  [/certified/i, 'Certified Guardian'],
  [/court/i, 'Court Appointed Legal Guardian'],
  [/mother/i, 'Natural Guardian & Mother'],
  [/father/i, 'Natural Guardian & Father'],
  [/legal\s*guardian/i, 'Legal Guardian'],
  [/natural\s*guardian/i, 'Natural Guardian'],
];

const sanitizeMinorSubList = (items: GpaPersonDetails[] | undefined): GpaPersonDetails[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && (item.name?.trim() || item.relativeName?.trim()))
    .map((item) => ({
      name: (item.name || '').trim(),
      relation: normalizeRelationOption(item.relation, ['S/o', 'D/o', 'C/o'], 'S/o'),
      relativeName: (item.relativeName || '').trim(),
      age: cleanAgeValue(item.age),
    }));
};

const sanitizeGuardianSubList = (items: GpaPersonDetails[] | undefined): GpaPersonDetails[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && (item.name?.trim() || item.relativeName?.trim()))
    .map((item) => ({
      capacity: pickOption(item.capacity, GUARDIAN_TITLE_RULES, 'Natural Guardian & Mother'),
      name: (item.name || '').trim(),
      relation: normalizeRelationOption(item.relation, ['S/o', 'W/o'], 'W/o'),
      relativeName: (item.relativeName || '').trim(),
      age: cleanAgeValue(item.age),
      address: extractVillageNameOnly(item.address),
    }));
};

const FIRM_DESIGNATION_RULES: Array<[RegExp, string]> = [
  [/designated/i, 'Designated Partner'],
  [/senior\s*partner/i, 'Senior Partner'],
  [/sleeping|dormant/i, 'Sleeping / Dormant Partner'],
  [/active|working\s*partner/i, 'Active / Working Partner'],
  [/authorized\s*partner/i, 'Authorized Partner'],
  [/managing\s*proprietor/i, 'Managing Proprietor'],
  [/sole\s*proprietor/i, 'Sole Proprietor'],
  [/proprietor/i, 'Proprietor'],
  [/gpa/i, 'General Power of Attorney (GPA) Holder'],
  [/poa|power\s*of\s*attorney/i, 'Power of Attorney (POA) Holder'],
  [/authorized.*representative/i, 'Authorized Representative'],
  [/authorized|signatory/i, 'Authorized Signatory'],
  [/ceo|chief\s*executive/i, 'Chief Executive Officer (CEO)'],
  [/manager/i, 'Manager'],
  [/managing.*partner|\bmd\b/i, 'Managing Partner'],
  [/partner/i, 'Partner'],
];

const SOCIETY_DESIGNATION_RULES: Array<[RegExp, string]> = [
  [/vice\s*president/i, 'Vice President'],
  [/president/i, 'President'],
  [/general\s*secretary/i, 'General Secretary'],
  [/joint\s*secretary/i, 'Joint Secretary'],
  [/secretary/i, 'Secretary'],
  [/joint\s*treasurer/i, 'Joint Treasurer'],
  [/treasurer/i, 'Treasurer'],
  [/managing\s*trustee/i, 'Managing Trustee'],
  [/trustee/i, 'Trustee'],
  [/vice\s*chairman/i, 'Vice Chairman'],
  [/chairman/i, 'Chairman'],
  [/convener/i, 'Convener'],
  [/managing\s*committee/i, 'Managing Committee Member'],
  [/governing\s*body/i, 'Governing Body Member'],
  [/executive\s*member/i, 'Executive Member'],
  [/founder|settlor/i, 'Founder / Settlor'],
  [/correspondent/i, 'Correspondent'],
  [/patron/i, 'Patron'],
  [/authorized.*signatory/i, 'Authorized Signatory'],
  [/authorized|representative/i, 'Authorized Representative'],
  [/manager/i, 'Manager'],
];

const COMPANY_DESIGNATION_RULES: Array<[RegExp, string]> = [
  [/chairman.*managing|\bcmd\b/i, 'Chairman & Managing Director (CMD)'],
  [/chairman/i, 'Chairman'],
  [/whole[-\s]*time\s*director/i, 'Whole-Time Director'],
  [/executive\s*director/i, 'Executive Director'],
  [/additional\s*director/i, 'Additional Director'],
  [/independent\s*director/i, 'Independent Director'],
  [/nominee\s*director/i, 'Nominee Director'],
  [/managing\s*director|\bmd\b/i, 'Managing Director'],
  [/director/i, 'Director'],
  [/company\s*secretary|\bcs\b/i, 'Company Secretary (CS)'],
  [/ceo|chief\s*executive/i, 'Chief Executive Officer (CEO)'],
  [/cfo|chief\s*financial/i, 'Chief Financial Officer (CFO)'],
  [/coo|chief\s*operating/i, 'Chief Operating Officer (COO)'],
  [/poa|power\s*of\s*attorney/i, 'Power of Attorney (POA) Holder'],
  [/general\s*manager/i, 'General Manager'],
  [/manager/i, 'Manager'],
  [/promoter/i, 'Promoter'],
  [/authorized.*representative/i, 'Authorized Representative'],
  [/authorized|signatory/i, 'Authorized Signatory'],
];

const sanitizeEntitySubList = (items: GpaPersonDetails[] | undefined): GpaPersonDetails[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.name?.trim())
    .map((item) => ({
      name: (item.name || '').trim(),
      regNo: (item.regNo || '').trim(),
      address: extractVillageNameOnly(item.address),
    }));
};

const sanitizeRepresentativeSubList = (
  items: GpaPersonDetails[] | undefined,
  designationRules: Array<[RegExp, string]>,
  fallbackDesignation: string
): GpaPersonDetails[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && (item.name?.trim() || item.relativeName?.trim()))
    .map((item) => ({
      capacity: pickOption(item.capacity, designationRules, fallbackDesignation),
      name: (item.name || '').trim(),
      relation: normalizeRelationOption(item.relation, ['S/o', 'W/o'], 'S/o'),
      relativeName: (item.relativeName || '').trim(),
      age: cleanAgeValue(item.age),
      address: extractVillageNameOnly(item.address),
    }));
};

export const hasExtractedPartyData = (item?: PartyExtract | PartyDetails | null): boolean => {
  if (!item) return false;
  return Boolean(
    item.name?.trim() ||
      item.relativeName?.trim() ||
      item.representativeName?.trim() ||
      (Array.isArray(item.additionalPrincipals) && item.additionalPrincipals.some((ap) => ap.name?.trim())) ||
      (Array.isArray(item.additionalAttorneys) && item.additionalAttorneys.some((aa) => aa.name?.trim())) ||
      (Array.isArray(item.additionalMinors) && item.additionalMinors.some((am) => am.name?.trim())) ||
      (Array.isArray(item.additionalGuardians) && item.additionalGuardians.some((ag) => ag.name?.trim())) ||
      (Array.isArray(item.additionalEntities) && item.additionalEntities.some((ae) => ae.name?.trim())) ||
      (Array.isArray(item.additionalRepresentatives) && item.additionalRepresentatives.some((ar) => ar.name?.trim()))
  );
};

/**
 * Maps an extracted party strictly to ONLY the fields that exist in PartiesForm
 * for its detected partyType (no unused or occupation fields).
 */
export function mapExtractedPartyToFormFields(raw: PartyExtract): PartyDetails {
  const pType = normalizeDetectedPartyType(raw);

  const baseEmpty: PartyDetails = {
    partyType: pType,
    sharePercentage: '',
    name: '',
    relation: 'S/o',
    relativeName: '',
    age: '',
    occupation: '',
    address: '',
    representativeType: '',
    representativeName: '',
    representativeRelation: 'S/o',
    representativeRelativeName: '',
    representativeAge: '',
    representativeOccupation: '',
    representativeAddress: '',
    gpaDocDetails: '',
    additionalPrincipals: [],
    additionalAttorneys: [],
    additionalMinors: [],
    additionalGuardians: [],
    additionalEntities: [],
    additionalRepresentatives: [],
    companyRegNo: '',
    additionalDetails: '',
  };

  switch (pType) {
    case 'minor':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'D/o', 'C/o'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        additionalMinors: sanitizeMinorSubList(raw.additionalMinors),
        representativeType: pickOption(
          raw.representativeType,
          GUARDIAN_TITLE_RULES,
          'Natural Guardian & Father'
        ),
        representativeName: (raw.representativeName || '').trim(),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        address: extractVillageNameOnly(raw.address || raw.representativeAddress),
        additionalGuardians: sanitizeGuardianSubList(raw.additionalGuardians),
      };

    case 'firm':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        companyRegNo: (raw.companyRegNo || '').trim(),
        address: extractVillageNameOnly(raw.address),
        additionalEntities: sanitizeEntitySubList(raw.additionalEntities),
        representativeType: pickOption(
          raw.representativeType,
          FIRM_DESIGNATION_RULES,
          'Managing Partner'
        ),
        representativeName: (raw.representativeName || '').trim(),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        representativeAddress: extractVillageNameOnly(raw.representativeAddress),
        additionalRepresentatives: sanitizeRepresentativeSubList(
          raw.additionalRepresentatives,
          FIRM_DESIGNATION_RULES,
          'Partner'
        ),
      };

    case 'society':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        companyRegNo: (raw.companyRegNo || '').trim(),
        address: extractVillageNameOnly(raw.address),
        additionalEntities: sanitizeEntitySubList(raw.additionalEntities),
        representativeType: pickOption(
          raw.representativeType,
          SOCIETY_DESIGNATION_RULES,
          'President'
        ),
        representativeName: (raw.representativeName || '').trim(),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        representativeAddress: extractVillageNameOnly(raw.representativeAddress),
        additionalRepresentatives: sanitizeRepresentativeSubList(
          raw.additionalRepresentatives,
          SOCIETY_DESIGNATION_RULES,
          'General Secretary'
        ),
      };

    case 'company':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        companyRegNo: (raw.companyRegNo || '').trim(),
        address: extractVillageNameOnly(raw.address),
        additionalEntities: sanitizeEntitySubList(raw.additionalEntities),
        representativeType: pickOption(
          raw.representativeType,
          COMPANY_DESIGNATION_RULES,
          'Managing Director'
        ),
        representativeName: (raw.representativeName || '').trim(),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        representativeAddress: extractVillageNameOnly(raw.representativeAddress),
        additionalRepresentatives: sanitizeRepresentativeSubList(
          raw.additionalRepresentatives,
          COMPANY_DESIGNATION_RULES,
          'Director'
        ),
      };

    case 'others_huf':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        companyRegNo: (raw.companyRegNo || '').trim(),
        address: extractVillageNameOnly(raw.address),
        representativeType: pickOption(
          raw.representativeType,
          [
            [/manager/i, 'Manager'],
            [/representative/i, 'Representative'],
          ],
          'Karta / Family Head'
        ),
        representativeName: (raw.representativeName || '').trim(),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        representativeAddress: extractVillageNameOnly(raw.representativeAddress),
      };

    case 'guardian':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        representativeType: pickOption(
          raw.representativeType,
          [
            [/adoptive.*father/i, 'Adoptive Father & Natural Guardian'],
            [/adoptive.*mother/i, 'Adoptive Mother & Natural Guardian'],
            [/step[-\s]*father/i, 'Step-Father & Guardian'],
            [/step[-\s]*mother/i, 'Step-Mother & Guardian'],
            [/paternal.*grandfather/i, 'Guardian & Paternal Grandfather'],
            [/paternal.*grandmother/i, 'Guardian & Paternal Grandmother'],
            [/maternal.*grandfather/i, 'Guardian & Maternal Grandfather'],
            [/maternal.*grandmother/i, 'Guardian & Maternal Grandmother'],
            [/grandfather/i, 'Guardian & Paternal Grandfather'],
            [/grandmother/i, 'Guardian & Paternal Grandmother'],
            [/brother/i, 'Guardian & Elder Brother'],
            [/sister/i, 'Guardian & Elder Sister'],
            [/maternal.*uncle/i, 'Guardian & Maternal Uncle'],
            [/uncle/i, 'Guardian & Paternal Uncle'],
            [/maternal.*aunt/i, 'Guardian & Maternal Aunt'],
            [/aunt/i, 'Guardian & Paternal Aunt'],
            [/spouse|husband|wife/i, 'Guardian & Spouse'],
            [/next\s*friend/i, 'Next Friend & Guardian'],
            [/testamentary/i, 'Testamentary Guardian'],
            [/de\s*facto/i, 'De Facto Guardian'],
            [/certified/i, 'Certified Guardian'],
            [/court/i, 'Court Appointed Legal Guardian'],
            [/mother/i, 'Natural Guardian & Mother'],
            [/father/i, 'Natural Guardian & Father'],
            [/legal\s*guardian/i, 'Legal Guardian'],
            [/natural\s*guardian/i, 'Natural Guardian'],
          ],
          'Natural Guardian & Father'
        ),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'W/o'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
        representativeName: (raw.representativeName || '').trim(),
        representativeAge: (raw.representativeAge !== undefined && raw.representativeAge !== null ? String(raw.representativeAge) : '').trim(),
        gpaDocDetails: (raw.gpaDocDetails || '').trim(),
      };

    case 'confirming_party':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'W/o', 'D/o'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
        representativeType: pickOption(
          raw.representativeType,
          [
            [/neighbor|boundary/i, 'Boundary Neighbor'],
            [/family/i, 'Family Member Confirming Title'],
            [/co-?sharer|previous/i, 'Co-sharer / Previous Owner'],
            [/other/i, 'Other'],
          ],
          'Prior Agreement Holder'
        ),
        gpaDocDetails: (raw.gpaDocDetails || '').trim(),
      };

    case 'consenting_party':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['W/o', 'S/o', 'D/o'], 'W/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
        representativeType: pickOption(
          raw.representativeType,
          [
            [/noc|legal\s*successor/i, 'Legal Successor Giving NOC'],
            [/prior\s*right/i, 'Prior Right Holder'],
            [/other/i, 'Other'],
          ],
          'Family Member / Co-parcener'
        ),
        additionalDetails: (raw.additionalDetails || '').trim(),
      };

    case 'legal_heir':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'D/o', 'W/o'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
        representativeName: (raw.representativeName || '').trim(),
        representativeType: pickOption(
          raw.representativeType,
          [
            [/daughter/i, 'Daughter & Legal Heir'],
            [/wife|spouse/i, 'Wife / Surviving Spouse'],
            [/successor/i, 'Legal Successor'],
          ],
          'Son & Legal Heir'
        ),
        gpaDocDetails: (raw.gpaDocDetails || '').trim(),
      };

    case 'principal':
      return {
        ...baseEmpty,
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'W/o', 'D/o'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
        additionalPrincipals: sanitizeGpaSubList(raw.additionalPrincipals, false),
        gpaDocDetails: extractGpaDocNoOnly(raw.gpaDocDetails),
        representativeName: (raw.representativeName || '').trim(),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o', 'D/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        representativeAddress: extractVillageNameOnly(raw.representativeAddress),
        additionalAttorneys: sanitizeGpaSubList(raw.additionalAttorneys, false),
      };

    case 'attorney':
      return {
        ...baseEmpty,
        gpaDocDetails: extractGpaDocNoOnly(raw.gpaDocDetails),
        representativeName: (raw.representativeName || '').trim(),
        representativeType: pickOption(
          raw.representativeType,
          [
            [/special|spa/i, 'Special Power of Attorney (SPA) Holder'],
            [/authorized\s*agent/i, 'Authorized Agent'],
          ],
          'General Power of Attorney (GPA) Holder'
        ),
        representativeRelation: normalizeRelationOption(raw.representativeRelation, ['S/o', 'W/o', 'D/o'], 'S/o'),
        representativeRelativeName: (raw.representativeRelativeName || '').trim(),
        representativeAge: cleanAgeValue(raw.representativeAge),
        representativeAddress: extractVillageNameOnly(raw.representativeAddress),
        additionalAttorneys: sanitizeGpaSubList(raw.additionalAttorneys, true),
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'W/o', 'D/o'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
        additionalPrincipals: sanitizeGpaSubList(raw.additionalPrincipals, false),
      };

    case 'individual':
    default:
      return {
        ...baseEmpty,
        partyType: 'individual',
        name: (raw.name || '').trim(),
        relation: normalizeRelationOption(raw.relation, ['S/o', 'W/o', 'D/o', 'C/o', 'Rep. by'], 'S/o'),
        relativeName: (raw.relativeName || '').trim(),
        age: cleanAgeValue(raw.age),
        address: extractVillageNameOnly(raw.address),
      };
  }
}

export interface ExtractedSketchData {
  documentScope?: PlanDocumentScope;
  northDim: string;
  southDim: string;
  eastDim: string;
  westDim: string;
  dimensionUnit?: 'Feet' | 'Metres';
  northBoundary?: string;
  southBoundary?: string;
  eastBoundary?: string;
  westBoundary?: string;
  roadSides?: ('North' | 'South' | 'East' | 'West')[];
  roadWidth?: string;
  roadLayoutType?: string;
  tJunctionSide?: 'North' | 'South' | 'East' | 'West';
  approachRoadWidth?: string;
  deadEndType?: 'dead-end' | 'cul-de-sac';
  deadEndSide?: 'left' | 'right' | 'both';
  propertyType?: string;
  northRotation?: number;
  northSymbolStyle?: 'cadastral' | 'compass' | 'architectural' | 'minimal';
  ownerName?: string;
  areaSqYards?: number | '';
  areaSqMtrs?: number | '';
  surveyNo?: string;
  plotNo?: string;
  houseNo?: string;
  houseAuthority?: string;
  locationTemplateType?: string;
  nearHNo?: string;
  executant?: PartyExtract | PartyExtract[];
  claimant?: PartyExtract | PartyExtract[];
  executants?: PartyExtract[];
  claimants?: PartyExtract[];
  locality?: string;
  village?: string;
  mandal?: string;
  district?: string;
  house?: {
    enabled?: boolean;
    widthFeet?: number;
    lengthFeet?: number;
    widthRaw?: string;
    lengthRaw?: string;
    structureType?: string;
    roofType?: string;
    plinthPrefix?: string;
    plinthAreaSqFt?: number;
    plinthAreaSqYds?: number;
    setbackNorth?: string;
    setbackSouth?: string;
    setbackEast?: string;
    setbackWest?: string;
  };
  houses?: Array<{
    id?: string;
    name?: string;
    position?: any;
    enabled?: boolean;
    widthFeet?: number;
    lengthFeet?: number;
    widthRaw?: string;
    lengthRaw?: string;
    structureType?: string;
    roofType?: string;
    plinthPrefix?: string;
    plinthAreaSqFt?: number;
    plinthAreaSqYds?: number;
    showMeasurements?: boolean;
    showSetbacks?: boolean;
    setbackNorth?: string;
    setbackSouth?: string;
    setbackEast?: string;
    setbackWest?: string;
  }>;
  title?: string;
  summaryNotes?: string;
}

export async function analyzeManualSketch(imageBase64: string, mimeType: string = 'image/jpeg'): Promise<ExtractedSketchData> {
  try {
    const response = await accountFetch('/api/analyze-sketch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        imageBase64,
        mimeType,
      }),
    });

    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Failed to analyze drawing.');
    }

    return result.data as ExtractedSketchData;
  } catch (error: any) {
    console.error('Sketch AI service error:', error);
    throw error;
  }
}

/**
 * Apply extracted sketch/document details to an existing PlanDocument, returning the new PlanDocument.
 */
export function applyExtractedDataToPlan(
  currentPlan: PlanDocument,
  extracted: ExtractedSketchData
): PlanDocument {
  const unit = extracted.dimensionUnit === 'Metres' ? 'Metres' : 'Feet';

  const nRaw = extracted.northDim || currentPlan.boundaries.northDim.raw;
  const sRaw = extracted.southDim || currentPlan.boundaries.southDim.raw;
  const eRaw = extracted.eastDim || currentPlan.boundaries.eastDim.raw;
  const wRaw = extracted.westDim || currentPlan.boundaries.westDim.raw;

  const northDim = parseDimension(nRaw, unit);
  const southDim = parseDimension(sRaw, unit);
  const eastDim = parseDimension(eRaw, unit);
  const westDim = parseDimension(wRaw, unit);

  // Auto calculate area in Sq. Yards if not explicitly given
  let areaYards = extracted.areaSqYards;
  if (!areaYards || areaYards <= 0) {
    const avgW = (northDim.normalized + southDim.normalized) / 2;
    const avgH = (eastDim.normalized + westDim.normalized) / 2;
    if (unit === 'Feet') {
      areaYards = Math.round(((avgW * avgH) / 9) * 100) / 100;
    } else {
      // Metres to Sq Yards (1 sq.m = 1.19599 sq.yds)
      areaYards = Math.round((avgW * avgH * 1.19599) * 100) / 100;
    }
  }

  const areaMtrs = calculateSqMtrs(areaYards);

  const roadSides = (extracted.roadSides && extracted.roadSides.length > 0
    ? extracted.roadSides
    : (extracted.roadLayoutType ? ['South'] : currentPlan.boundaries.roadSides)) as RoadSideOption[];

  const updatedBoundaries: BoundaryDimensions = {
    ...currentPlan.boundaries,
    dimensionUnit: unit,
    northDim,
    southDim,
    eastDim,
    westDim,
    northBoundary: extracted.northBoundary || currentPlan.boundaries.northBoundary || 'Plot No. 24',
    southBoundary: extracted.southBoundary || currentPlan.boundaries.southBoundary || '30\'-0" WIDE ROAD',
    eastBoundary: extracted.eastBoundary || currentPlan.boundaries.eastBoundary || 'Plot No. 12',
    westBoundary: extracted.westBoundary || currentPlan.boundaries.westBoundary || 'Neighbour Property',
    roadWidth: extracted.roadWidth || currentPlan.boundaries.roadWidth || '30\'-0"',
    roadSides,
    cornerProperty: roadSides.length > 1,
    roadLayoutType: (extracted.roadLayoutType as any) || currentPlan.boundaries.roadLayoutType || (roadSides.length > 1 ? 'Two Side Road / Corner' : 'One Side Road'),
    tJunctionSide: extracted.tJunctionSide || currentPlan.boundaries.tJunctionSide || 'South',
    approachRoadWidth: extracted.approachRoadWidth || currentPlan.boundaries.approachRoadWidth || '30\'-0"',
    deadEndType: extracted.deadEndType || currentPlan.boundaries.deadEndType || 'dead-end',
    deadEndSide: extracted.deadEndSide || currentPlan.boundaries.deadEndSide || 'right',
    northRotation: extracted.northRotation !== undefined ? extracted.northRotation : currentPlan.boundaries.northRotation,
    northSymbolStyle: extracted.northSymbolStyle || currentPlan.boundaries.northSymbolStyle || 'cadastral',
  };

  // Extract Clean House Number
  let rawExtractedHNo = (extracted.houseNo || '').trim();
  if (!rawExtractedHNo && extracted.nearHNo) {
    // Attempt to extract house number pattern e.g. 6-5-48/2, 1-45, 12-4/A, 5-60 from nearHNo
    const match = extracted.nearHNo.match(/([0-9]+[-/][0-9]+(?:[-/][a-zA-Z0-9]+)?)/);
    if (match && match[1]) {
      rawExtractedHNo = match[1].trim();
    }
  }

  // Clean prefixes if any leaked in
  const cleanHouseNo = rawExtractedHNo
    .replace(/^(NEAR\/ADJACENT|NEAR|ADJACENT|OPP\.?|BESIDE|BEARING|H\.NO\.?|DOOR\s+NO\.?|D\.NO\.?|\s)+/gi, '')
    .trim();

  const finalHouseNo = cleanHouseNo || currentPlan.property.houseNo || '';
  const finalHouseAuthority = extracted.houseAuthority || currentPlan.property.houseAuthority || 'Municipal Council House No.';
  const finalPropType = (extracted.propertyType as any) || currentPlan.property.propertyType || 'Plot';
  const finalPlotNo = extracted.plotNo !== undefined ? (extracted.plotNo || '') : (currentPlan.property.plotNo || '');
  const finalSurveyNo = extracted.surveyNo !== undefined ? (extracted.surveyNo || '') : currentPlan.property.surveyNo;

  // Determine Location Template Type & formatted nearHNo
  let templateType = (extracted.locationTemplateType as any) || currentPlan.property.locationTemplateType;
  let computedNearHNo = extracted.nearHNo || currentPlan.property.nearHNo;

  if (finalPropType === 'House' || finalPropType === 'Demolished House' || finalPropType === 'Part Open Place') {
    templateType = finalPlotNo ? 'bearing_and_plot' : 'bearing_only';
    const authPrefix = finalHouseAuthority.toLowerCase().startsWith('bearing ') ? finalHouseAuthority : `bearing ${finalHouseAuthority}`;
    const cleanH = finalHouseNo.startsWith('.') ? finalHouseNo.substring(1).trim() : finalHouseNo;
    const houseStr = cleanH ? (authPrefix.endsWith('.') ? `${authPrefix}${cleanH}` : `${authPrefix}.${cleanH}`) : '';
    if (finalPlotNo) {
      computedNearHNo = houseStr ? `${houseStr} and in plot no.${finalPlotNo}` : `in plot no.${finalPlotNo}`;
    } else {
      computedNearHNo = houseStr;
    }
  } else {
    // Plot / Open Plot / Open Place
    if (!templateType || templateType === 'bearing_and_plot' || templateType === 'bearing_only') {
      templateType = 'near_adjacent_hno';
    }
    if (finalHouseNo && (!computedNearHNo || computedNearHNo.includes('_______'))) {
      if (templateType === 'adjacent_hno') {
        computedNearHNo = `ADJACENT H.NO.${finalHouseNo}`;
      } else if (templateType === 'opp_hno') {
        computedNearHNo = `OPP. H.NO.${finalHouseNo}`;
      } else if (templateType === 'beside_hno') {
        computedNearHNo = `BESIDE H.NO.${finalHouseNo}`;
      } else if (templateType === 'near_hno') {
        computedNearHNo = `NEAR H.NO.${finalHouseNo}`;
      } else {
        computedNearHNo = `NEAR/ADJACENT H.NO.${finalHouseNo}`;
      }
    }
  }

  // House Structure Details
  const isHouseType = finalPropType === 'House';
  const hasExtractedHouse = isHouseType || extracted.house?.enabled || (Array.isArray(extracted.houses) && extracted.houses.length > 0);

  // Exact Plinth Area extracted from uploaded document
  const extractedPlinthSqFt = extracted.house?.plinthAreaSqFt ?? (extracted.houses?.[0]?.plinthAreaSqFt);
  const housePlinthSqFt = (extractedPlinthSqFt !== undefined && extractedPlinthSqFt !== null && extractedPlinthSqFt > 0)
    ? extractedPlinthSqFt
    : (extracted.house?.widthFeet && extracted.house?.lengthFeet ? Math.round(extracted.house.widthFeet * extracted.house.lengthFeet * 100) / 100 : 1172.00);

  const housePlinthSqYds = extracted.house?.plinthAreaSqYds ?? (extracted.houses?.[0]?.plinthAreaSqYds) ?? Math.round((housePlinthSqFt / 9) * 100) / 100;

  // Derive width & length if given, or calculate dimensions matching exact plinth area
  let houseWidthFeet = extracted.house?.widthFeet || extracted.houses?.[0]?.widthFeet;
  let houseLengthFeet = extracted.house?.lengthFeet || extracted.houses?.[0]?.lengthFeet;

  if (!houseWidthFeet || !houseLengthFeet) {
    if (housePlinthSqFt > 0) {
      // Create pleasing architectural aspect ratio (approx 1:1.4) that matches the exact plinth area
      const approxW = Math.max(10, Math.round(Math.sqrt(housePlinthSqFt / 1.45) * 10) / 10);
      const approxL = Math.round((housePlinthSqFt / approxW) * 10) / 10;
      houseWidthFeet = approxW;
      houseLengthFeet = approxL;
    } else {
      houseWidthFeet = 28;
      houseLengthFeet = 41.85;
    }
  }

  const primaryStructureType = extracted.house?.structureType || extracted.houses?.[0]?.structureType || 'R.C.C. Building';
  const primaryRoofType = extracted.house?.roofType || extracted.houses?.[0]?.roofType || 'R.C.C. Slab';
  const primaryPlinthPrefix = extracted.house?.plinthPrefix || extracted.houses?.[0]?.plinthPrefix || 'R.C.C.';

  // Format width & length raw strings
  const formatFeetInches = (val: number): string => {
    const totalInches = Math.round(val * 12);
    const feet = Math.floor(totalInches / 12);
    const inches = totalInches % 12;
    return inches > 0 ? `${feet}'-${inches}"` : `${feet}'-0"`;
  };

  const primaryHouseObj: any = {
    id: 'house-1',
    name: extracted.houses?.[0]?.name || 'Main House',
    position: 'center',
    enabled: true,
    widthFeet: houseWidthFeet,
    lengthFeet: houseLengthFeet,
    widthRaw: extracted.house?.widthRaw || extracted.houses?.[0]?.widthRaw || formatFeetInches(houseWidthFeet),
    lengthRaw: extracted.house?.lengthRaw || extracted.houses?.[0]?.lengthRaw || formatFeetInches(houseLengthFeet),
    structureType: primaryStructureType,
    roofType: primaryRoofType,
    plinthPrefix: primaryPlinthPrefix,
    plinthAreaSqFt: housePlinthSqFt,
    plinthAreaSqYds: housePlinthSqYds,
    showMeasurements: true,
    showSetbacks: true,
    setbackNorth: extracted.house?.setbackNorth || extracted.houses?.[0]?.setbackNorth || "12'-0\"",
    setbackSouth: extracted.house?.setbackSouth || extracted.houses?.[0]?.setbackSouth || "12'-0\"",
    setbackEast: extracted.house?.setbackEast || extracted.houses?.[0]?.setbackEast || "8'-0\"",
    setbackWest: extracted.house?.setbackWest || extracted.houses?.[0]?.setbackWest || "8'-0\"",
    houseAuthority: finalHouseAuthority,
  };

  // Map all extracted houses if an array was returned
  const allExtractedHouses = (Array.isArray(extracted.houses) && extracted.houses.length > 0)
    ? extracted.houses.map((h, i) => {
        const hSqFt = h.plinthAreaSqFt || (h.widthFeet && h.lengthFeet ? Math.round(h.widthFeet * h.lengthFeet * 100) / 100 : housePlinthSqFt);
        const hSqYds = h.plinthAreaSqYds || Math.round((hSqFt / 9) * 100) / 100;
        const hW = h.widthFeet || houseWidthFeet;
        const hL = h.lengthFeet || houseLengthFeet;
        return {
          id: h.id || `house-${i + 1}`,
          name: h.name || (i === 0 ? 'Main House' : `Structure ${i + 1}`),
          position: h.position || (i === 0 ? 'center' : (i === 1 ? 'east' : 'west')),
          enabled: h.enabled !== false,
          widthFeet: hW,
          lengthFeet: hL,
          widthRaw: h.widthRaw || formatFeetInches(hW),
          lengthRaw: h.lengthRaw || formatFeetInches(hL),
          structureType: h.structureType || primaryStructureType,
          roofType: h.roofType || primaryRoofType,
          plinthPrefix: h.plinthPrefix || primaryPlinthPrefix,
          plinthAreaSqFt: hSqFt,
          plinthAreaSqYds: hSqYds,
          showMeasurements: h.showMeasurements !== false,
          showSetbacks: h.showSetbacks !== false,
          setbackNorth: h.setbackNorth || "12'-0\"",
          setbackSouth: h.setbackSouth || "12'-0\"",
          setbackEast: h.setbackEast || "8'-0\"",
          setbackWest: h.setbackWest || "8'-0\"",
          houseAuthority: finalHouseAuthority,
        };
      })
    : (hasExtractedHouse ? [primaryHouseObj] : currentPlan.property.houses);

  const updatedProperty: PropertyDetails = {
    ...currentPlan.property,
    propertyType: finalPropType,
    areaSqYards: areaYards,
    areaSqMtrs: areaMtrs,
    surveyNo: finalSurveyNo,
    plotNo: finalPlotNo,
    houseNo: finalHouseNo,
    houseAuthority: finalHouseAuthority,
    locationTemplateType: templateType,
    nearHNo: computedNearHNo,
    locality: extracted.locality || currentPlan.property.locality,
    village: extracted.village || currentPlan.property.village,
    mandal: extracted.mandal || currentPlan.property.mandal,
    district: extracted.district || currentPlan.property.district,
    house: hasExtractedHouse ? primaryHouseObj : {
      ...(currentPlan.property.house || {}),
      enabled: false,
    },
    houses: allExtractedHouses,
  };

  // Extract and apply all Executants (Sellers) with automatic partyType detection & exact form-field mapping
  const rawExecList: PartyExtract[] = [];
  if (Array.isArray(extracted.executants) && extracted.executants.length > 0) {
    rawExecList.push(...extracted.executants);
  } else if (Array.isArray(extracted.executant) && extracted.executant.length > 0) {
    rawExecList.push(...extracted.executant);
  } else if (extracted.executant && !Array.isArray(extracted.executant)) {
    const singleExec = extracted.executant as PartyExtract;
    if (hasExtractedPartyData(singleExec)) {
      rawExecList.push(singleExec);
    }
  }

  const validExecutants: PartyDetails[] = rawExecList
    .filter((e) => hasExtractedPartyData(e))
    .map((e) => mapExtractedPartyToFormFields(e));

  const updatedExecutant = validExecutants.length > 0
    ? validExecutants
    : (extracted.ownerName && extracted.ownerName.trim()
        ? [mapExtractedPartyToFormFields({ partyType: 'individual', name: extracted.ownerName.trim() })]
        : currentPlan.executant);

  // Extract and apply all Claimants (Purchasers) with automatic partyType detection & exact form-field mapping
  const rawClaimList: PartyExtract[] = [];
  if (Array.isArray(extracted.claimants) && extracted.claimants.length > 0) {
    rawClaimList.push(...extracted.claimants);
  } else if (Array.isArray(extracted.claimant) && extracted.claimant.length > 0) {
    rawClaimList.push(...extracted.claimant);
  } else if (extracted.claimant && !Array.isArray(extracted.claimant)) {
    const singleClaim = extracted.claimant as PartyExtract;
    if (hasExtractedPartyData(singleClaim)) {
      rawClaimList.push(singleClaim);
    }
  }

  const validClaimants: PartyDetails[] = rawClaimList
    .filter((c) => hasExtractedPartyData(c))
    .map((c) => mapExtractedPartyToFormFields(c));

  const updatedClaimant = validClaimants.length > 0 ? validClaimants : currentPlan.claimant;

  if (extracted.documentScope) {
    const plan = extracted.documentScope === 'parties' ? currentPlan : withPlanDocumentProperty(currentPlan, extracted, parseDimension);
    return { ...plan, executant: updatedExecutant, claimant: updatedClaimant };
  }

  return {
    ...currentPlan,
    title: extracted.title || currentPlan.title,
    updatedAt: new Date().toISOString().split('T')[0],
    boundaries: updatedBoundaries,
    property: updatedProperty,
    executant: updatedExecutant,
    claimant: updatedClaimant,
  };
}

export async function parseDocumentFile(input: { fileBase64?: string; mimeType?: string; textContent?: string }, scope: PlanDocumentScope, signal: AbortSignal): Promise<ExtractedSketchData> {
  try {
    const response = await accountFetch('/api/parse-document', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...input, scope }),
      signal,
    });

    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Failed to parse document.');
    }

    return { ...result.data, documentScope: scope } as ExtractedSketchData;
  } catch (error: any) {
    if (!signal.aborted) console.error('Document parsing service error:', error);
    throw error;
  }
}
