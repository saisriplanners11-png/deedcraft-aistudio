import React, { useState } from 'react';
import { GpaPersonDetails, PartyDetails, Witnesses } from '../types';
import { UserCheck, Users, Calendar, MapPin, Plus, Trash2, Sparkles, Upload, Loader2, CheckCircle2, ChevronDown, Percent, ShieldCheck } from 'lucide-react';
import { parseDocumentFile, mapExtractedPartyToFormFields, hasExtractedPartyData, extractVillageNameOnly, extractGpaDocNoOnly } from '../services/sketchAiService';
import { planDocumentInput } from '../../../plan-document-input';

export const PARTY_TYPE_OPTIONS = [
  { value: 'individual', label: 'Individual', labelTe: 'సాధారణ వ్యక్తిగత యజమాని' },
  { value: 'minor', label: 'Minor', labelTe: 'మైనర్ & సంరక్షకుడు' },
  { value: 'firm', label: 'Firm / LLP', labelTe: 'ఫర్మ్ / పార్ట్‌నర్‌షిప్ / LLP' },
  { value: 'society', label: 'Society / Association', labelTe: 'సొసైటీ / అసోసియేషన్ / ట్రస్ట్' },
  { value: 'company', label: 'Company', labelTe: 'ప్రైవేట్ లేదా పబ్లిక్ లిమిటెడ్ కంపెనీ' },
  { value: 'others_huf', label: 'Others / HUF', labelTe: 'హిందూ అవిభక్త కుటుంబం (HUF)' },
  { value: 'guardian', label: 'Guardian (సంరక్షకుడు)', labelTe: 'Guardian (సంరక్షకుడు)' },
  { value: 'confirming_party', label: 'Confirming Party (నిర్ధారణ పక్షం)', labelTe: 'Confirming Party (నిర్ధారణ పక్షం)' },
  { value: 'consenting_party', label: 'Consenting Party (సమ్మతిని ఇచ్చే పక్షం)', labelTe: 'Consenting Party (సమ్మతిని ఇచ్చే పక్షం)' },
  { value: 'legal_heir', label: 'Legal Heir (చట్టబద్ధమైన వారసుడు)', labelTe: 'Legal Heir (చట్టబద్ధమైన వారసుడు)' },
  { value: 'principal', label: 'Principal (పవర్ ఆఫ్ అటార్నీ ఇచ్చేవారు)', labelTe: 'Principal (పవర్ ఆఫ్ అటార్నీ ఇచ్చేవారు)' },
  { value: 'attorney', label: 'Attorney / Agent (ఏజెంట్)', labelTe: 'Attorney / Agent (ఏజెంట్)' },
] as const;

export const normalizePartyType = (type?: string): string => {
  if (!type) return 'individual';
  if (type === 'gpa_attorney') return 'attorney';
  if (type === 'minor_guardian') return 'minor';
  return type;
};

interface PartiesFormProps {
  executant: PartyDetails[];
  claimant: PartyDetails[];
  witnesses: Witnesses;
  onExecutantChange: (updated: PartyDetails[]) => void;
  onClaimantChange: (updated: PartyDetails[]) => void;
  onWitnessesChange: (updated: Witnesses) => void;
  onApplyExtractedData?: (extracted: any) => void;
}

const RELATION_OPTIONS = [
  { value: 'S/o', label: 'S/o (Son of)' },
  { value: 'W/o', label: 'W/o (Wife of)' },
  { value: 'D/o', label: 'D/o (Daughter of)' },
  { value: 'C/o', label: 'C/o (Care of)' },
  { value: 'Rep. by', label: 'Rep. by (Represented by)' },
];

const GUARDIAN_TITLE_OPTIONS = [
  { value: 'Natural Guardian & Father', label: 'Natural Guardian & Father (సహజ సంరక్షకుడు - తండ్రి)' },
  { value: 'Natural Guardian & Mother', label: 'Natural Guardian & Mother (సహజ సంరక్షకురాలు - తల్లి)' },
  { value: 'Natural Guardian', label: 'Natural Guardian (సహజ సంరక్షకుడు)' },
  { value: 'Legal Guardian', label: 'Legal Guardian (చట్టబద్ధమైన సంరక్షకుడు)' },
  { value: 'Court Appointed Legal Guardian', label: 'Court Appointed Legal Guardian (కోర్టు నియమిత సంరక్షకుడు)' },
  { value: 'Testamentary Guardian', label: 'Testamentary Guardian (వీలునామా ద్వారా నియమిత సంరక్షకుడు)' },
  { value: 'De Facto Guardian', label: 'De Facto Guardian (వాస్తవ సంరక్షకుడు)' },
  { value: 'Certified Guardian', label: 'Certified Guardian (సర్టిఫైడ్ గార్డియన్)' },
  { value: 'Adoptive Father & Natural Guardian', label: 'Adoptive Father & Natural Guardian (దత్తత తండ్రి)' },
  { value: 'Adoptive Mother & Natural Guardian', label: 'Adoptive Mother & Natural Guardian (దత్తత తల్లి)' },
  { value: 'Step-Father & Guardian', label: 'Step-Father & Guardian (సవతి తండ్రి)' },
  { value: 'Step-Mother & Guardian', label: 'Step-Mother & Guardian (సవతి తల్లి)' },
  { value: 'Guardian & Paternal Grandfather', label: 'Guardian & Paternal Grandfather (తాత - తండ్రి తండ్రి)' },
  { value: 'Guardian & Paternal Grandmother', label: 'Guardian & Paternal Grandmother (నానమ్మ - తండ్రి తల్లి)' },
  { value: 'Guardian & Maternal Grandfather', label: 'Guardian & Maternal Grandfather (తాత - తల్లి తండ్రి)' },
  { value: 'Guardian & Maternal Grandmother', label: 'Guardian & Maternal Grandmother (అమ్మమ్మ - తల్లి తల్లి)' },
  { value: 'Guardian & Elder Brother', label: 'Guardian & Elder Brother (అన్న / సంరక్షకుడు)' },
  { value: 'Guardian & Elder Sister', label: 'Guardian & Elder Sister (అక్క / సంరక్షకురాలు)' },
  { value: 'Guardian & Paternal Uncle', label: 'Guardian & Paternal Uncle (పెదనాన్న / చిన్నాన్న)' },
  { value: 'Guardian & Maternal Uncle', label: 'Guardian & Maternal Uncle (మేనమామ)' },
  { value: 'Guardian & Paternal Aunt', label: 'Guardian & Paternal Aunt (మేనత్త)' },
  { value: 'Guardian & Maternal Aunt', label: 'Guardian & Maternal Aunt (పిన్ని / పెద్దమ్మ)' },
  { value: 'Guardian & Spouse', label: 'Guardian & Spouse (భర్త / భార్య - సంరక్షకుడు)' },
  { value: 'Next Friend & Guardian', label: 'Next Friend & Guardian (నెక్స్ట్ ఫ్రెండ్ / సంరక్షకుడు)' },
];

const FIRM_DESIGNATION_OPTIONS = [
  { value: 'Managing Partner', label: 'Managing Partner (మేనేజింగ్ పార్ట్‌నర్)' },
  { value: 'Partner', label: 'Partner (పార్ట్‌నర్)' },
  { value: 'Designated Partner', label: 'Designated Partner (డిసిగ్నేటెడ్ పార్ట్‌నర్)' },
  { value: 'Senior Partner', label: 'Senior Partner (సీనియర్ పార్ట్‌నర్)' },
  { value: 'Active / Working Partner', label: 'Active / Working Partner (వర్కింగ్ పార్ట్‌నర్)' },
  { value: 'Sleeping / Dormant Partner', label: 'Sleeping / Dormant Partner (స్లీపింగ్ పార్ట్‌నర్)' },
  { value: 'Authorized Partner', label: 'Authorized Partner (అధీకృత పార్ట్‌నర్)' },
  { value: 'Managing Proprietor', label: 'Managing Proprietor (మేనేజింగ్ ప్రొప్రైటర్)' },
  { value: 'Proprietor', label: 'Proprietor (ప్రొప్రైటర్ / యజమాని)' },
  { value: 'Sole Proprietor', label: 'Sole Proprietor (ఏకైక యజమాని)' },
  { value: 'Authorized Signatory', label: 'Authorized Signatory (అధీకృత సంతకందారు)' },
  { value: 'Authorized Representative', label: 'Authorized Representative (అధీకృత ప్రతినిధి)' },
  { value: 'General Power of Attorney (GPA) Holder', label: 'GPA Holder (జనరల్ పవర్ ఆఫ్ అటార్నీ)' },
  { value: 'Power of Attorney (POA) Holder', label: 'POA Holder (పవర్ ఆఫ్ అటార్నీ)' },
  { value: 'Chief Executive Officer (CEO)', label: 'CEO (సీఈఓ)' },
  { value: 'Manager', label: 'Manager (మేనేజర్)' },
];

const SOCIETY_DESIGNATION_OPTIONS = [
  { value: 'President', label: 'President (ప్రెసిడెంట్ / అధ్యక్షుడు)' },
  { value: 'Vice President', label: 'Vice President (వైస్ ప్రెసిడెంట్ / ఉపాధ్యక్షుడు)' },
  { value: 'General Secretary', label: 'General Secretary (జనరల్ సెక్రటరీ / ప్రధాన కార్యదర్శి)' },
  { value: 'Secretary', label: 'Secretary (సెక్రటరీ / కార్యదర్శి)' },
  { value: 'Joint Secretary', label: 'Joint Secretary (జాయింట్ సెక్రటరీ / సహాయ కార్యదర్శి)' },
  { value: 'Treasurer', label: 'Treasurer (ట్రెజరర్ / కోశాధికారి)' },
  { value: 'Joint Treasurer', label: 'Joint Treasurer (జాయింట్ ట్రెజరర్)' },
  { value: 'Managing Trustee', label: 'Managing Trustee (మేనేజింగ్ ట్రస్టీ)' },
  { value: 'Trustee', label: 'Trustee (ట్రస్టీ)' },
  { value: 'Chairman', label: 'Chairman (ఛైర్మన్)' },
  { value: 'Vice Chairman', label: 'Vice Chairman (వైస్ ఛైర్మన్)' },
  { value: 'Convener', label: 'Convener (కన్వీనర్)' },
  { value: 'Executive Member', label: 'Executive Member (కార్యవర్గ సభ్యుడు)' },
  { value: 'Managing Committee Member', label: 'Managing Committee Member (మేనేజింగ్ కమిటీ సభ్యుడు)' },
  { value: 'Governing Body Member', label: 'Governing Body Member (గవర్నింగ్ బాడీ సభ్యుడు)' },
  { value: 'Founder / Settlor', label: 'Founder / Settlor (వ్యవస్థాపకుడు)' },
  { value: 'Correspondent', label: 'Correspondent (కరస్పాండెంట్)' },
  { value: 'Patron', label: 'Patron (పోషకుడు / పాట్రన్)' },
  { value: 'Authorized Signatory', label: 'Authorized Signatory (అధీకృత సంతకందారు)' },
  { value: 'Authorized Representative', label: 'Authorized Representative (అధీకృత ప్రతినిధి)' },
  { value: 'Manager', label: 'Manager (మేనేజర్)' },
];

const COMPANY_DESIGNATION_OPTIONS = [
  { value: 'Managing Director', label: 'Managing Director (మేనేజింగ్ డైరెక్టర్)' },
  { value: 'Chairman & Managing Director (CMD)', label: 'Chairman & Managing Director - CMD (ఛైర్మన్ & ఎండీ)' },
  { value: 'Chairman', label: 'Chairman (ఛైర్మన్)' },
  { value: 'Whole-Time Director', label: 'Whole-Time Director (హోల్-టైమ్ డైరెక్టర్)' },
  { value: 'Executive Director', label: 'Executive Director (ఎగ్జిక్యూటివ్ డైరెక్టర్)' },
  { value: 'Additional Director', label: 'Additional Director (అడిషనల్ డైరెక్టర్)' },
  { value: 'Independent Director', label: 'Independent Director (ఇండిపెండెంట్ డైరెక్టర్)' },
  { value: 'Nominee Director', label: 'Nominee Director (నామినీ డైరెక్టర్)' },
  { value: 'Director', label: 'Director (డైరెక్టర్)' },
  { value: 'Chief Executive Officer (CEO)', label: 'CEO (సీఈఓ)' },
  { value: 'Chief Financial Officer (CFO)', label: 'CFO (సీఎఫ్‌ఓ)' },
  { value: 'Chief Operating Officer (COO)', label: 'COO (సీఓఓ)' },
  { value: 'Company Secretary (CS)', label: 'Company Secretary - CS (కంపెనీ సెక్రటరీ)' },
  { value: 'Authorized Signatory', label: 'Authorized Signatory (అధీకృత సంతకందారు)' },
  { value: 'Authorized Representative', label: 'Authorized Representative (అధీకృత ప్రతినిధి)' },
  { value: 'Power of Attorney (POA) Holder', label: 'POA Holder (పవర్ ఆఫ్ అటార్నీ)' },
  { value: 'General Manager', label: 'General Manager (జనరల్ మేనేజర్)' },
  { value: 'Manager', label: 'Manager (మేనేజర్)' },
  { value: 'Promoter', label: 'Promoter (ప్రమోటర్)' },
];

const getOrdinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const getEmptyParty = (): PartyDetails => ({
  partyType: 'individual',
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
});

export const PartiesForm: React.FC<PartiesFormProps> = ({
  executant,
  claimant,
  witnesses,
  onExecutantChange,
  onClaimantChange,
  onWitnessesChange,
  onApplyExtractedData,
}) => {
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [extractedFeedback, setExtractedFeedback] = useState<string | null>(null);

  const documentRead = React.useRef<AbortController | null>(null);
  const applyDocument = React.useRef(onApplyExtractedData);
  applyDocument.current = onApplyExtractedData;
  React.useEffect(() => () => documentRead.current?.abort(), []);

  const handleDocumentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    documentRead.current?.abort();
    const controller = new AbortController();
    documentRead.current = controller;
    setIsUploadingDoc(true);
    try {
      const input = await planDocumentInput(file, controller.signal);
      const extracted = await parseDocumentFile(input, 'parties', controller.signal);
      if (controller.signal.aborted) return;

      const rawExecs = extracted.executants || (Array.isArray(extracted.executant) ? extracted.executant : (extracted.executant ? [extracted.executant] : []));
      const rawClaims = extracted.claimants || (Array.isArray(extracted.claimant) ? extracted.claimant : (extracted.claimant ? [extracted.claimant] : []));

      const validExecs: PartyDetails[] = rawExecs
        .filter((item) => hasExtractedPartyData(item))
        .map((item) => mapExtractedPartyToFormFields(item));

      const validClaims: PartyDetails[] = rawClaims
        .filter((item) => hasExtractedPartyData(item))
        .map((item) => mapExtractedPartyToFormFields(item));

      if (applyDocument.current) {
        applyDocument.current(extracted);
      } else {
        if (validExecs.length > 0) onExecutantChange(validExecs);
        if (validClaims.length > 0) onClaimantChange(validClaims);
      }

      const execTypeLabels = Array.from(
        new Set(
          validExecs.map(
            (ex) => PARTY_TYPE_OPTIONS.find((opt) => opt.value === ex.partyType)?.label || ex.partyType || 'Individual'
          )
        )
      ).join(', ');

      setExtractedFeedback(
        `సంగ్రహించబడ్డాయి: ${validExecs.length || (extracted.executant ? 1 : 0)} Executants${execTypeLabels ? ` (${execTypeLabels})` : ''}, ${validClaims.length || (extracted.claimant ? 1 : 0)} Claimants Auto-Filled!`
      );
    } catch (err: any) {
      if (controller.signal.aborted) return;
      alert('డ్యాక్యుమెంట్ పార్సింగ్ విఫలమైంది: ' + (err.message || 'Error'));
    } finally {
      if (documentRead.current === controller) {
        documentRead.current = null;
        setIsUploadingDoc(false);
      }
      e.target.value = '';
    }
  };

  const updateParty = (list: PartyDetails[], index: number, field: keyof PartyDetails, value: string, setter: (updated: PartyDetails[]) => void) => {
    const updated = [...list];
    updated[index] = { ...updated[index], [field]: value };
    setter(updated);
  };

  const handleAddressBlur = (
    list: PartyDetails[],
    index: number,
    field: 'address' | 'representativeAddress',
    rawValue: string,
    setter: (updated: PartyDetails[]) => void
  ) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    if (/[,;]|H\.?\s*NO\.?|D\.?\s*NO\.?|VILLAGE|MANDAL|MDL\.?|DIST|PIN|R\/O|NAGAR|COLONY|ROAD|STREET/i.test(trimmed)) {
      const village = extractVillageNameOnly(trimmed);
      if (village && village !== rawValue) {
        updateParty(list, index, field, village, setter);
      }
    }
  };

  const handleGpaDocNoBlur = (
    list: PartyDetails[],
    index: number,
    rawValue: string,
    setter: (updated: PartyDetails[]) => void
  ) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const docNoOnly = extractGpaDocNoOnly(trimmed);
    if (docNoOnly && docNoOnly !== rawValue) {
      updateParty(list, index, 'gpaDocDetails', docNoOnly, setter);
    }
  };

  const addParty = (list: PartyDetails[], setter: (updated: PartyDetails[]) => void) => {
    setter([...list, getEmptyParty()]);
  };

  const removeParty = (list: PartyDetails[], index: number, setter: (updated: PartyDetails[]) => void) => {
    if (list.length <= 1) {
      setter([getEmptyParty()]);
    } else {
      setter(list.filter((_, i) => i !== index));
    }
  };

  type SubPersonListField =
    | 'additionalPrincipals'
    | 'additionalAttorneys'
    | 'additionalMinors'
    | 'additionalGuardians'
    | 'additionalEntities'
    | 'additionalRepresentatives';

  const addGpaSubPerson = (
    list: PartyDetails[],
    index: number,
    field: SubPersonListField,
    setter: (updated: PartyDetails[]) => void,
    defaultCapacity?: string
  ) => {
    const updated = [...list];
    const current = updated[index];
    const existing = current[field] || [];
    const nextItem: GpaPersonDetails = {
      name: '',
      relation: 'S/o',
      relativeName: '',
      age: '',
      address: '',
      regNo: '',
      ...(defaultCapacity ? { capacity: defaultCapacity } : {}),
    };
    updated[index] = { ...current, [field]: [...existing, nextItem] };
    setter(updated);
  };

  const updateGpaSubPerson = (
    list: PartyDetails[],
    index: number,
    field: SubPersonListField,
    subIndex: number,
    subField: keyof GpaPersonDetails,
    value: string,
    setter: (updated: PartyDetails[]) => void
  ) => {
    const updated = [...list];
    const current = updated[index];
    const existing = [...(current[field] || [])];
    existing[subIndex] = { ...existing[subIndex], [subField]: value };
    updated[index] = { ...current, [field]: existing };
    setter(updated);
  };

  const handleGpaSubAddressBlur = (
    list: PartyDetails[],
    index: number,
    field: SubPersonListField,
    subIndex: number,
    rawValue: string,
    setter: (updated: PartyDetails[]) => void
  ) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    if (/[,;]|H\.?\s*NO\.?|D\.?\s*NO\.?|VILLAGE|MANDAL|MDL\.?|DIST|PIN|R\/O|NAGAR|COLONY|ROAD|STREET/i.test(trimmed)) {
      const village = extractVillageNameOnly(trimmed);
      if (village && village !== rawValue) {
        updateGpaSubPerson(list, index, field, subIndex, 'address', village, setter);
      }
    }
  };

  const removeGpaSubPerson = (
    list: PartyDetails[],
    index: number,
    field: SubPersonListField,
    subIndex: number,
    setter: (updated: PartyDetails[]) => void
  ) => {
    const updated = [...list];
    const current = updated[index];
    const existing = current[field] || [];
    updated[index] = { ...current, [field]: existing.filter((_, i) => i !== subIndex) };
    setter(updated);
  };

  const renderPartyList = (parties: PartyDetails[], type: 'executant' | 'claimant', title: string, subtitle: string, Icon: React.ElementType, iconBg: string, iconColor: string) => {
    const isExec = type === 'executant';
    const setter = isExec ? onExecutantChange : onClaimantChange;
    const roleName = isExec ? 'Executant / Seller' : 'Claimant / Purchaser';

    return (
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 ${iconBg} ${iconColor} rounded-lg`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 tracking-tight">{title}</h2>
                <span className="text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80 px-2 py-0.5 rounded-md tabular-nums">
                  Total: {parties.length}
                </span>
              </div>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {parties.map((p, index) => {
            const rawPType = p.partyType || 'individual';
            const pType = normalizePartyType(rawPType);

            return (
              <div key={index} className="space-y-4 relative p-4 bg-[#F8FAFC] border border-slate-200/90 rounded-xl">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-800 bg-white border border-slate-200 px-2.5 py-0.5 rounded shadow-2xs">
                      {getOrdinal(index + 1)} {roleName} Details
                    </span>
                    {index === 0 && (
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                        Primary
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {parties.length > 1 && (
                      <button
                        type="button"
                        title={`Remove ${roleName} ${index + 1}`}
                        onClick={() => removeParty(parties, index, setter)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                    {parties.length === 1 && (
                      <button
                        type="button"
                        title="Clear details"
                        onClick={() => removeParty(parties, index, setter)}
                        className="px-2 py-1 text-[10px] text-slate-500 hover:text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Party Type & Share Percentage Fields (Matching Registration Portal Style shown in picture) */}
                <div className="bg-white border-2 border-slate-300 rounded-lg p-3.5 space-y-3 shadow-2xs">
                  {/* Party type */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5 flex items-center justify-between">
                      <span>Party type</span>
                      <span className="text-[11px] font-medium text-slate-500">పార్టీ రకం</span>
                    </label>
                    <div className="relative">
                      <select
                        value={pType}
                        onChange={(e) => updateParty(parties, index, 'partyType', e.target.value as any, setter)}
                        className="w-full appearance-none px-3.5 py-2.5 pr-10 text-sm font-semibold text-slate-900 bg-white border-2 border-slate-300 rounded-lg shadow-2xs hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 cursor-pointer"
                      >
                        <option value="" disabled>Choose an option...</option>
                        <option value="individual">Individual</option>
                        <option value="minor">Minor</option>
                        <option value="firm">Firm / LLP</option>
                        <option value="society">Society / Association</option>
                        <option value="company">Company</option>
                        <option value="others_huf">Others / HUF</option>
                        <option value="guardian">Guardian (సంరక్షకుడు)</option>
                        <option value="confirming_party">Confirming Party (నిర్ధారణ పక్షం)</option>
                        <option value="consenting_party">Consenting Party (సమ్మతిని ఇచ్చే పక్షం)</option>
                        <option value="legal_heir">Legal Heir (చట్టబద్ధమైన వారసుడు)</option>
                        <option value="principal">Principal (పవర్ ఆఫ్ అటార్నీ ఇచ్చేవారు)</option>
                        <option value="attorney">Attorney / Agent (ఏజెంట్)</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Active Type Badge */}
                  <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-600 border-t border-slate-100">
                    <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      {PARTY_TYPE_OPTIONS.find((o) => o.value === pType)?.label || 'Individual'}
                    </span>
                    <span className="text-slate-500">
                      {PARTY_TYPE_OPTIONS.find((o) => o.value === pType)?.labelTe || ''}
                    </span>
                  </div>
                </div>

                {/* FORM FIELDS BY PARTY TYPE */}

                {/* 1. INDIVIDUAL */}
                {pType === 'individual' && (
                  <div className="space-y-3 bg-white p-3.5 rounded-lg border border-slate-200">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Full Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder={`e.g. ${isExec ? 'CHINTA RAJESH' : 'GUNDA LAXMI'}`}
                        value={p.name}
                        onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900 uppercase"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-1">
                        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Relation
                        </label>
                        <select
                          value={p.relation || 'S/o'}
                          onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-800"
                        >
                          {RELATION_OPTIONS.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Relative Name <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Father's / Husband's Name"
                          value={p.relativeName}
                          onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900 uppercase"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Age (Years)
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="number"
                          placeholder="e.g. 38"
                          value={p.age}
                          onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Address (Village Name Only)
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Village Name (e.g. SIRCILLA)"
                          value={p.address}
                          onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                          onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                          className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900 uppercase"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. MINOR */}
                {pType === 'minor' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-blue-600">
                    {/* A. Multiple Minors */}
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          A. Minor Details (మైనర్ వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded">
                          Total Minors: {1 + (p.additionalMinors?.length || 0)}
                        </span>
                      </div>

                      {/* Minor #1 */}
                      <div className="p-3 bg-blue-50/30 border border-blue-200/70 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-blue-900 block">
                          Minor #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Minor Full Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. KOTHA RAHUL"
                              value={p.name}
                              onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Minor Age (Years) *</label>
                            <input
                              type="number"
                              placeholder="e.g. 12"
                              value={p.age}
                              onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Minor Relation</label>
                            <select
                              value={p.relation || 'S/o'}
                              onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium text-slate-800"
                            >
                              <option value="S/o">S/o (Son of)</option>
                              <option value="D/o">D/o (Daughter of)</option>
                              <option value="C/o">C/o (Care of)</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Father / Mother / Relative Name</label>
                            <input
                              type="text"
                              placeholder="e.g. KOTHA SRINIVAS"
                              value={p.relativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Minors (#2+) */}
                      {(p.additionalMinors || []).map((am, subIdx) => (
                        <div key={subIdx} className="p-3 bg-blue-50/30 border border-blue-200/70 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-blue-900">
                              Minor #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalMinors', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Minor Full Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA ANANYA"
                                value={am.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalMinors', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Minor Age (Years) *</label>
                              <input
                                type="number"
                                placeholder="e.g. 9"
                                value={am.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalMinors', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Minor Relation</label>
                              <select
                                value={am.relation || 'S/o'}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalMinors', subIdx, 'relation', e.target.value, setter)}
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium text-slate-800"
                              >
                                <option value="S/o">S/o (Son of)</option>
                                <option value="D/o">D/o (Daughter of)</option>
                                <option value="C/o">C/o (Care of)</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Father / Mother / Relative Name</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA SRINIVAS"
                                value={am.relativeName || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalMinors', subIdx, 'relativeName', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalMinors', setter)}
                        className="w-full py-2 bg-blue-50/70 hover:bg-blue-100/80 border border-dashed border-blue-300 rounded-lg text-xs font-bold text-blue-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Minor</span>
                      </button>
                    </div>

                    {/* B. Multiple Natural / Legal Guardians */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          B. Natural / Legal Guardian Details (సంరక్షకుని వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                          Total Guardians: {1 + (p.additionalGuardians?.length || 0)}
                        </span>
                      </div>

                      {/* Guardian #1 */}
                      <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-800 block">
                          Guardian #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Guardian Title</label>
                            <select
                              value={p.representativeType || 'Natural Guardian & Father'}
                              onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              {GUARDIAN_TITLE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Guardian Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. KOTHA SRINIVAS"
                              value={p.representativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-blue-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Guardian Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.representativeRelation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Father Name"
                                value={p.representativeRelativeName || ''}
                                onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Guardian Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 42"
                              value={p.representativeAge || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>

                      {/* Additional Guardians (#2+) */}
                      {(p.additionalGuardians || []).map((ag, subIdx) => (
                        <div key={subIdx} className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800">
                              Guardian #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalGuardians', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Guardian Title</label>
                              <select
                                value={ag.capacity || 'Natural Guardian & Mother'}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalGuardians', subIdx, 'capacity', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                {GUARDIAN_TITLE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Guardian Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA LAXMI"
                                value={ag.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalGuardians', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-blue-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Guardian Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={ag.relation || 'W/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalGuardians', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Relative Name"
                                  value={ag.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalGuardians', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Guardian Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 38"
                                value={ag.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalGuardians', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={ag.address || ''}
                              onChange={(e) => updateGpaSubPerson(parties, index, 'additionalGuardians', subIdx, 'address', e.target.value, setter)}
                              onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalGuardians', subIdx, e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalGuardians', setter, 'Natural Guardian & Mother')}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Natural / Legal Guardian</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. FIRM / LLP */}
                {pType === 'firm' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-teal-600">
                    {/* A. Multiple Firms / LLPs */}
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          A. Firm / LLP Details (ఫర్మ్ / భాగస్వామ్య వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded">
                          Total Firms: {1 + (p.additionalEntities?.length || 0)}
                        </span>
                      </div>

                      {/* Firm #1 */}
                      <div className="p-3 bg-teal-50/30 border border-teal-200/70 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-teal-900 block">
                          Firm / LLP #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Firm / LLP Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. M/S SAI SRI TRADERS"
                              value={p.name}
                              onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Registration / GST No.</label>
                            <input
                              type="text"
                              placeholder="e.g. Regd No. 123/2021"
                              value={p.companyRegNo || ''}
                              onChange={(e) => updateParty(parties, index, 'companyRegNo', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Firm Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>

                      {/* Additional Firms (#2+) */}
                      {(p.additionalEntities || []).map((ae, subIdx) => (
                        <div key={subIdx} className="p-3 bg-teal-50/30 border border-teal-200/70 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-teal-900">
                              Firm / LLP #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalEntities', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Firm / LLP Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. M/S SRI LAXMI ENTERPRISES"
                                value={ae.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Registration / GST No.</label>
                              <input
                                type="text"
                                placeholder="e.g. Regd No. 456/2022"
                                value={ae.regNo || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'regNo', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Firm Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={ae.address || ''}
                              onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'address', e.target.value, setter)}
                              onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalEntities', subIdx, e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalEntities', setter)}
                        className="w-full py-2 bg-teal-50/70 hover:bg-teal-100/80 border border-dashed border-teal-300 rounded-lg text-xs font-bold text-teal-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Firm / LLP</span>
                      </button>
                    </div>

                    {/* B. Multiple Partners / Authorized Representatives */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          B. Managing Partner / Representative Details:
                        </span>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                          Total Partners: {1 + (p.additionalRepresentatives?.length || 0)}
                        </span>
                      </div>

                      {/* Partner #1 */}
                      <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-800 block">
                          Partner / Representative #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                            <select
                              value={p.representativeType || 'Managing Partner'}
                              onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              {FIRM_DESIGNATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Partner Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. KOTHA SRINIVAS"
                              value={p.representativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-teal-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.representativeRelation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Relative Name"
                                value={p.representativeRelativeName || ''}
                                onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 40"
                              value={p.representativeAge || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Partner Address (Village)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.representativeAddress || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAddress', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'representativeAddress', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Partners (#2+) */}
                      {(p.additionalRepresentatives || []).map((ar, subIdx) => (
                        <div key={subIdx} className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800">
                              Partner / Representative #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                              <select
                                value={ar.capacity || 'Partner'}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'capacity', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                {FIRM_DESIGNATION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Partner Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. VEMULA RAMESH"
                                value={ar.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-teal-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={ar.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Relative Name"
                                  value={ar.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 38"
                                value={ar.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Partner Address (Village)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={ar.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalRepresentatives', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalRepresentatives', setter, 'Partner')}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Partner / Representative</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 4. SOCIETY / ASSOCIATION */}
                {pType === 'society' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-amber-600">
                    {/* A. Multiple Societies / Associations */}
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          A. Society / Association Details (సొసైటీ / అసోసియేషన్ వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded">
                          Total Societies: {1 + (p.additionalEntities?.length || 0)}
                        </span>
                      </div>

                      {/* Society #1 */}
                      <div className="p-3 bg-amber-50/30 border border-amber-200/70 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-amber-900 block">
                          Society / Association #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Society / Association Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. SRI SEETHA RAMA EDUCATIONAL SOCIETY"
                              value={p.name}
                              onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Registration No.</label>
                            <input
                              type="text"
                              placeholder="e.g. Regd No. 456/2015"
                              value={p.companyRegNo || ''}
                              onChange={(e) => updateParty(parties, index, 'companyRegNo', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Registered Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>

                      {/* Additional Societies (#2+) */}
                      {(p.additionalEntities || []).map((ae, subIdx) => (
                        <div key={subIdx} className="p-3 bg-amber-50/30 border border-amber-200/70 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-900">
                              Society / Association #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalEntities', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Society / Association Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. SRI VENKATESWARA WELFARE TRUST"
                                value={ae.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Registration No.</label>
                              <input
                                type="text"
                                placeholder="e.g. Regd No. 789/2018"
                                value={ae.regNo || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'regNo', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Registered Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={ae.address || ''}
                              onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'address', e.target.value, setter)}
                              onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalEntities', subIdx, e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalEntities', setter)}
                        className="w-full py-2 bg-amber-50/70 hover:bg-amber-100/80 border border-dashed border-amber-300 rounded-lg text-xs font-bold text-amber-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Society / Association</span>
                      </button>
                    </div>

                    {/* B. Multiple Society Representatives */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          B. President / Secretary / Representative Details:
                        </span>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                          Total Representatives: {1 + (p.additionalRepresentatives?.length || 0)}
                        </span>
                      </div>

                      {/* Representative #1 */}
                      <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-800 block">
                          Representative #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                            <select
                              value={p.representativeType || 'President'}
                              onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              {SOCIETY_DESIGNATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Representative Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. VEMULA RAMA RAO"
                              value={p.representativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-amber-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.representativeRelation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Relative Name"
                                value={p.representativeRelativeName || ''}
                                onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 50"
                              value={p.representativeAge || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Address (Village)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.representativeAddress || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAddress', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'representativeAddress', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Representatives (#2+) */}
                      {(p.additionalRepresentatives || []).map((ar, subIdx) => (
                        <div key={subIdx} className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800">
                              Representative #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                              <select
                                value={ar.capacity || 'General Secretary'}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'capacity', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                {SOCIETY_DESIGNATION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Representative Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA SRINIVAS"
                                value={ar.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-amber-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={ar.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Relative Name"
                                  value={ar.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 46"
                                value={ar.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Address (Village)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={ar.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalRepresentatives', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalRepresentatives', setter, 'General Secretary')}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Representative</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 5. COMPANY */}
                {pType === 'company' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-indigo-600">
                    {/* A. Multiple Companies */}
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          A. Company Details (ప్రైవేట్ / పబ్లిక్ లిమిటెడ్ కంపెనీ వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded">
                          Total Companies: {1 + (p.additionalEntities?.length || 0)}
                        </span>
                      </div>

                      {/* Company #1 */}
                      <div className="p-3 bg-indigo-50/30 border border-indigo-200/70 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-indigo-900 block">
                          Company #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Company Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. M/S SRI RAMA CONSTRUCTIONS PRIVATE LIMITED"
                              value={p.name}
                              onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">CIN / Registration No.</label>
                            <input
                              type="text"
                              placeholder="e.g. CIN: U12345TG2020PTC123456"
                              value={p.companyRegNo || ''}
                              onChange={(e) => updateParty(parties, index, 'companyRegNo', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Registered Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>

                      {/* Additional Companies (#2+) */}
                      {(p.additionalEntities || []).map((ae, subIdx) => (
                        <div key={subIdx} className="p-3 bg-indigo-50/30 border border-indigo-200/70 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-indigo-900">
                              Company #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalEntities', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Company Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. M/S SRI VENKATESWARA INFRA PRIVATE LIMITED"
                                value={ae.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">CIN / Registration No.</label>
                              <input
                                type="text"
                                placeholder="e.g. U12345TG2022PTC654321"
                                value={ae.regNo || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'regNo', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Registered Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={ae.address || ''}
                              onChange={(e) => updateGpaSubPerson(parties, index, 'additionalEntities', subIdx, 'address', e.target.value, setter)}
                              onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalEntities', subIdx, e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalEntities', setter)}
                        className="w-full py-2 bg-indigo-50/70 hover:bg-indigo-100/80 border border-dashed border-indigo-300 rounded-lg text-xs font-bold text-indigo-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Company</span>
                      </button>
                    </div>

                    {/* B. Multiple Authorized Representatives / Directors */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          B. Authorized Representative / Director (ప్రతినిధి / డైరెక్టర్):
                        </span>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                          Total Directors: {1 + (p.additionalRepresentatives?.length || 0)}
                        </span>
                      </div>

                      {/* Director #1 */}
                      <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-800 block">
                          Director / Representative #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                            <select
                              value={p.representativeType || 'Managing Director'}
                              onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              {COMPANY_DESIGNATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Director Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. VEMULA RAMA RAO"
                              value={p.representativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-indigo-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Director Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.representativeRelation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Father/Husband"
                                value={p.representativeRelativeName || ''}
                                onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Director Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 45"
                              value={p.representativeAge || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Director Address (Village)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.representativeAddress || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAddress', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'representativeAddress', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Directors (#2+) */}
                      {(p.additionalRepresentatives || []).map((ar, subIdx) => (
                        <div key={subIdx} className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800">
                              Director / Representative #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                              <select
                                value={ar.capacity || 'Director'}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'capacity', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                {COMPANY_DESIGNATION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Director Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA SRINIVAS"
                                value={ar.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-indigo-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Director Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={ar.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Father/Husband"
                                  value={ar.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Director Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 40"
                                value={ar.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Director Address (Village)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={ar.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalRepresentatives', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalRepresentatives', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalRepresentatives', setter, 'Director')}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Director / Representative</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 6. OTHERS / HUF */}
                {pType === 'others_huf' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-amber-700">
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        A. HUF / Entity Details (HUF / ఉమ్మడి కుటుంబం వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">HUF / Entity Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. VEMULA RAMA RAO (HUF)"
                            value={p.name}
                            onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">HUF PAN No. (Optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. ABCDE1234F"
                            value={p.companyRegNo || ''}
                            onChange={(e) => updateParty(parties, index, 'companyRegNo', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">HUF / Family Address (Village Name Only)</label>
                        <input
                          type="text"
                          placeholder="Village Name (e.g. SIRCILLA)"
                          value={p.address}
                          onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                          onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        B. Karta / Manager Details (కర్త / కుటుంబ పెద్ద వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Designation</label>
                          <select
                            value={p.representativeType || 'Karta / Family Head'}
                            onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                          >
                            <option value="Karta / Family Head">Karta / Family Head (కర్త)</option>
                            <option value="Manager">Manager (మేనేజర్)</option>
                            <option value="Representative">Representative (ప్రతినిధి)</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Karta Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. VEMULA RAMA RAO"
                            value={p.representativeName || ''}
                            onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-amber-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Relative</label>
                          <div className="flex gap-1">
                            <select
                              value={p.representativeRelation || 'S/o'}
                              onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                              className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              <option value="S/o">S/o</option>
                              <option value="W/o">W/o</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Father Name"
                              value={p.representativeRelativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                          <input
                            type="number"
                            placeholder="e.g. 52"
                            value={p.representativeAge || ''}
                            onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Karta Address (Village)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.representativeAddress || ''}
                            onChange={(e) => updateParty(parties, index, 'representativeAddress', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'representativeAddress', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 7. GUARDIAN (సంరక్షకుడు) */}
                {pType === 'guardian' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-cyan-600">
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        A. Guardian Details (సంరక్షకుని వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Guardian Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. KOTHA SRINIVAS"
                            value={p.name}
                            onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-cyan-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Guardianship Capacity</label>
                          <select
                            value={p.representativeType || 'Natural Guardian & Father'}
                            onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                          >
                            {GUARDIAN_TITLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                          <div className="flex gap-1">
                            <select
                              value={p.relation || 'S/o'}
                              onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                              className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              <option value="S/o">S/o</option>
                              <option value="W/o">W/o</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Father Name"
                              value={p.relativeName}
                              onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                          <input
                            type="number"
                            placeholder="e.g. 38"
                            value={p.age}
                            onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Guardian Address (Village)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        B. On Behalf of Minor / Ward Details (మైనర్ / వార్డు వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Minor / Ward Full Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. KOTHA RAHUL"
                            value={p.representativeName || ''}
                            onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Minor Age & Relation</label>
                          <input
                            type="text"
                            placeholder="e.g. 10 Years, Son"
                            value={p.representativeAge || ''}
                            onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">Court Order / Appointment Doc (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. Court Order No. 45/2022 of Senior Civil Judge Court"
                          value={p.gpaDocDetails || ''}
                          onChange={(e) => updateParty(parties, index, 'gpaDocDetails', e.target.value, setter)}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 8. CONFIRMING PARTY (నిర్ధారణ పక్షం) */}
                {pType === 'confirming_party' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-emerald-600">
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        A. Confirming Party Details (నిర్ధారణ పక్షం వ్యక్తి / సంస్థ వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Confirming Party Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. BADAM SRINIVAS"
                            value={p.name}
                            onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-emerald-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                          <div className="flex gap-1">
                            <select
                              value={p.relation || 'S/o'}
                              onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                              className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              <option value="S/o">S/o</option>
                              <option value="W/o">W/o</option>
                              <option value="D/o">D/o</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Relative Name"
                              value={p.relativeName}
                              onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                          <input
                            type="number"
                            placeholder="e.g. 45"
                            value={p.age}
                            onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        B. Confirmation Role & Prior Agreement Details (నిర్ధారణ ఆధారం & కారణం):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Confirmation Role / Capacity</label>
                          <select
                            value={p.representativeType || 'Prior Agreement Holder'}
                            onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                          >
                            <option value="Prior Agreement Holder">Prior Agreement Holder (మునుపటి అగ్రిమెంట్ దారుడు)</option>
                            <option value="Boundary Neighbor">Boundary Neighbor (సరిహద్దు నిర్ధారణదారుడు)</option>
                            <option value="Family Member Confirming Title">Family Member Confirming Title (హక్కు నిర్ధారించు కుటుంబ సభ్యుడు)</option>
                            <option value="Co-sharer / Previous Owner">Co-sharer / Previous Owner (పూర్వపు వాటాదారు)</option>
                            <option value="Other">Other Capacity (ఇతర)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Reference Doc / Prior Agreement No. & Date</label>
                          <input
                            type="text"
                            placeholder="e.g. Agreement of Sale dt. 12/03/2023"
                            value={p.gpaDocDetails || ''}
                            onChange={(e) => updateParty(parties, index, 'gpaDocDetails', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 9. CONSENTING PARTY (సమ్మతిని ఇచ్చే పక్షం) */}
                {pType === 'consenting_party' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-violet-600">
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        A. Consenting Party Details (సమ్మతిని ఇచ్చే పక్షం వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Consenting Party Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. GUNDA LAXMI"
                            value={p.name}
                            onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-violet-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                          <div className="flex gap-1">
                            <select
                              value={p.relation || 'W/o'}
                              onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                              className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              <option value="W/o">W/o</option>
                              <option value="S/o">S/o</option>
                              <option value="D/o">D/o</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Relative Name"
                              value={p.relativeName}
                              onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                          <input
                            type="number"
                            placeholder="e.g. 42"
                            value={p.age}
                            onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        B. Consenting Reason & Notes (సమ్మతి కారణం):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Consenting Capacity</label>
                          <select
                            value={p.representativeType || 'Family Member / Co-parcener'}
                            onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                          >
                            <option value="Family Member / Co-parcener">Family Member / Co-parcener (కుటుంబ సభ్యుడు / ఉమ్మడి హక్కుదారు)</option>
                            <option value="Legal Successor Giving NOC">Legal Successor Giving NOC (నిరభ్యంతర పత్రం ఇచ్చే వారసుడు)</option>
                            <option value="Prior Right Holder">Prior Right Holder (హక్కుల సమ్మతిదారు)</option>
                            <option value="Other">Other Capacity (ఇతర)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Consent Notes / Details (Optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. Unconditional consent for registration"
                            value={p.additionalDetails || ''}
                            onChange={(e) => updateParty(parties, index, 'additionalDetails', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 10. LEGAL HEIR (చట్టబద్ధమైన వారసుడు) */}
                {pType === 'legal_heir' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-rose-600">
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        A. Legal Heir Details (చట్టబద్ధమైన వారసుని వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Legal Heir Full Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. CHINTA RAJESH"
                            value={p.name}
                            onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-rose-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                          <div className="flex gap-1">
                            <select
                              value={p.relation || 'S/o'}
                              onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                              className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              <option value="S/o">S/o</option>
                              <option value="D/o">D/o</option>
                              <option value="W/o">W/o</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Relative Name"
                              value={p.relativeName}
                              onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                          <input
                            type="number"
                            placeholder="e.g. 38"
                            value={p.age}
                            onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Address (Village Name Only)</label>
                          <input
                            type="text"
                            placeholder="Village Name (e.g. SIRCILLA)"
                            value={p.address}
                            onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                            onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        B. Deceased Owner & Succession Details (దివంగత అసలు యజమాని & వారసత్వ వివరాలు):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-700">Deceased Owner / Ancestor Name *</label>
                          <input
                            type="text"
                            placeholder="e.g. LATE CHINTA RAMAIAH"
                            value={p.representativeName || ''}
                            onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">Relationship with Deceased</label>
                          <select
                            value={p.representativeType || 'Son & Legal Heir'}
                            onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                          >
                            <option value="Son & Legal Heir">Son & Legal Heir (కుమారుడు & వారసుడు)</option>
                            <option value="Daughter & Legal Heir">Daughter & Legal Heir (కుమార్తె & వారసురాలు)</option>
                            <option value="Wife / Surviving Spouse">Wife / Surviving Spouse (భార్య & వారసురాలు)</option>
                            <option value="Legal Successor">Legal Successor (చట్టబద్ధమైన ప్రతినిధి)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">Family Member / Legal Heir Certificate Doc Details (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. Family Member Certificate No. FMC/123/2023 of Tahsildar Sircilla"
                          value={p.gpaDocDetails || ''}
                          onChange={(e) => updateParty(parties, index, 'gpaDocDetails', e.target.value, setter)}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 11. PRINCIPAL (పవర్ ఆఫ్ అటార్నీ ఇచ్చేవారు) */}
                {pType === 'principal' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-orange-600">
                    {/* A. Multiple Principals / Property Owners */}
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          A. Principal / Property Owner Details (ఆస్తి అసలు యజమాని / ప్రిన్సిపాల్):
                        </span>
                        <span className="text-[10px] font-bold bg-orange-50 text-orange-800 border border-orange-200 px-2 py-0.5 rounded">
                          Total Principals: {1 + (p.additionalPrincipals?.length || 0)}
                        </span>
                      </div>

                      {/* Principal #1 */}
                      <div className="p-3 bg-orange-50/30 border border-orange-200/70 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-orange-900 block">
                          Principal #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Principal Owner Full Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. VEMULA RAMA RAO"
                              value={p.name}
                              onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-orange-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.relation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                                <option value="D/o">D/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Relative Name"
                                value={p.relativeName}
                                onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 52"
                              value={p.age}
                              onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Principal Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.address}
                              onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Principals (#2+) */}
                      {(p.additionalPrincipals || []).map((ap, subIdx) => (
                        <div key={subIdx} className="p-3 bg-orange-50/30 border border-orange-200/70 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-orange-900">
                              Principal #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Principal Owner Full Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. VEMULA SITA"
                                value={ap.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-orange-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={ap.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                  <option value="D/o">D/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Relative Name"
                                  value={ap.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 48"
                                value={ap.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Principal Address (Village Name Only)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={ap.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalPrincipals', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalPrincipals', setter)}
                        className="w-full py-2 bg-orange-50/70 hover:bg-orange-100/80 border border-dashed border-orange-300 rounded-lg text-xs font-bold text-orange-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Principal / Property Owner</span>
                      </button>
                    </div>

                    {/* B. Multiple Appointed Attorneys / GPA Holders */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          B. Appointed Attorney / GPA Holder Details (అధికారం పొందిన ఏజెంట్ / GPA గ్రహీత):
                        </span>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                          Total GPA Holders: {1 + (p.additionalAttorneys?.length || 0)}
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">GPA Doc No. *</label>
                        <input
                          type="text"
                          placeholder="e.g. 8484/2025"
                          value={p.gpaDocDetails || ''}
                          onChange={(e) => updateParty(parties, index, 'gpaDocDetails', e.target.value, setter)}
                          onBlur={(e) => handleGpaDocNoBlur(parties, index, e.target.value, setter)}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-orange-300 rounded-md font-medium uppercase"
                        />
                      </div>

                      {/* GPA Holder #1 */}
                      <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-800 block">
                          GPA Holder #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Appointed GPA Holder Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. KOTHA SRINIVAS"
                              value={p.representativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.representativeRelation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                                <option value="D/o">D/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Relative Name"
                                value={p.representativeRelativeName || ''}
                                onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">GPA Holder Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 42"
                              value={p.representativeAge || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">GPA Holder Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.representativeAddress || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAddress', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'representativeAddress', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional GPA Holders (#2+) */}
                      {(p.additionalAttorneys || []).map((aa, subIdx) => (
                        <div key={subIdx} className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800">
                              GPA Holder #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Appointed GPA Holder Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA RAMESH"
                                value={aa.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Relation & Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={aa.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                  <option value="D/o">D/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Relative Name"
                                  value={aa.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">GPA Holder Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 38"
                                value={aa.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">GPA Holder Address (Village Name Only)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={aa.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalAttorneys', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalAttorneys', setter)}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Appointed Attorney / GPA Holder</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 12. ATTORNEY / AGENT (ఏజెంట్) & GPA */}
                {pType === 'attorney' && (
                  <div className="space-y-4 bg-white p-3.5 rounded-lg border border-slate-200 border-l-4 border-l-rose-700">
                    {/* A. Multiple Attorneys / GPA Holders */}
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          A. Attorney / Agent Details (ఏజెంట్ / GPA పొందిన వ్యక్తి వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200 px-2 py-0.5 rounded">
                          Total GPA Holders: {1 + (p.additionalAttorneys?.length || 0)}
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">GPA Doc No. *</label>
                        <input
                          type="text"
                          placeholder="e.g. 8484/2025"
                          value={p.gpaDocDetails || ''}
                          onChange={(e) => updateParty(parties, index, 'gpaDocDetails', e.target.value, setter)}
                          onBlur={(e) => handleGpaDocNoBlur(parties, index, e.target.value, setter)}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-rose-300 rounded-md font-medium uppercase"
                        />
                      </div>

                      {/* Attorney / GPA Holder #1 */}
                      <div className="p-3 bg-rose-50/30 border border-rose-200/70 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-rose-900 block">
                          Attorney / GPA Holder #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Attorney / Agent Full Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. KOTHA SRINIVAS"
                              value={p.representativeName || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeName', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-rose-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Agent Capacity</label>
                            <select
                              value={p.representativeType || 'General Power of Attorney (GPA) Holder'}
                              onChange={(e) => updateParty(parties, index, 'representativeType', e.target.value, setter)}
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                            >
                              <option value="General Power of Attorney (GPA) Holder">General Power of Attorney (GPA) Holder</option>
                              <option value="Special Power of Attorney (SPA) Holder">Special Power of Attorney (SPA) Holder</option>
                              <option value="Authorized Agent">Authorized Agent (అధికార ఏజెంట్)</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Agent Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.representativeRelation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'representativeRelation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                                <option value="D/o">D/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Father Name"
                                value={p.representativeRelativeName || ''}
                                onChange={(e) => updateParty(parties, index, 'representativeRelativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Agent Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 42"
                              value={p.representativeAge || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAge', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Agent Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.representativeAddress || ''}
                              onChange={(e) => updateParty(parties, index, 'representativeAddress', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'representativeAddress', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Attorneys / GPA Holders (#2+) */}
                      {(p.additionalAttorneys || []).map((aa, subIdx) => (
                        <div key={subIdx} className="p-3 bg-rose-50/30 border border-rose-200/70 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-rose-900">
                              Attorney / GPA Holder #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Attorney / Agent Full Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. KOTHA RAMESH"
                                value={aa.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-rose-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Agent Capacity</label>
                              <select
                                value={aa.capacity || 'General Power of Attorney (GPA) Holder'}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'capacity', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="General Power of Attorney (GPA) Holder">General Power of Attorney (GPA) Holder</option>
                                <option value="Special Power of Attorney (SPA) Holder">Special Power of Attorney (SPA) Holder</option>
                                <option value="Authorized Agent">Authorized Agent (అధికార ఏజెంట్)</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Agent Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={aa.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                  <option value="D/o">D/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Father Name"
                                  value={aa.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Agent Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 38"
                                value={aa.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Agent Address (Village Name Only)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={aa.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalAttorneys', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalAttorneys', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalAttorneys', setter, 'General Power of Attorney (GPA) Holder')}
                        className="w-full py-2 bg-rose-50/70 hover:bg-rose-100/80 border border-dashed border-rose-300 rounded-lg text-xs font-bold text-rose-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Attorney / GPA Holder</span>
                      </button>
                    </div>

                    {/* B. Multiple Principals / Actual Owners */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          B. Principal / Actual Owner Details (ఆస్తి అసలు యజమాని వివరాలు):
                        </span>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded">
                          Total Principals: {1 + (p.additionalPrincipals?.length || 0)}
                        </span>
                      </div>

                      {/* Principal #1 */}
                      <div className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-800 block">
                          Principal #1
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Principal Owner Full Name *</label>
                            <input
                              type="text"
                              placeholder="e.g. VEMULA RAMA RAO"
                              value={p.name}
                              onChange={(e) => updateParty(parties, index, 'name', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Principal Relative</label>
                            <div className="flex gap-1">
                              <select
                                value={p.relation || 'S/o'}
                                onChange={(e) => updateParty(parties, index, 'relation', e.target.value, setter)}
                                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                              >
                                <option value="S/o">S/o</option>
                                <option value="W/o">W/o</option>
                                <option value="D/o">D/o</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Relative Name"
                                value={p.relativeName}
                                onChange={(e) => updateParty(parties, index, 'relativeName', e.target.value, setter)}
                                className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">Principal Age</label>
                            <input
                              type="number"
                              placeholder="e.g. 52"
                              value={p.age}
                              onChange={(e) => updateParty(parties, index, 'age', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700">Principal Address (Village Name Only)</label>
                            <input
                              type="text"
                              placeholder="Village Name (e.g. SIRCILLA)"
                              value={p.address}
                              onChange={(e) => updateParty(parties, index, 'address', e.target.value, setter)}
                              onBlur={(e) => handleAddressBlur(parties, index, 'address', e.target.value, setter)}
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Principals (#2+) */}
                      {(p.additionalPrincipals || []).map((ap, subIdx) => (
                        <div key={subIdx} className="p-3 bg-slate-50/80 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800">
                              Principal #{subIdx + 2}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, setter)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Principal Owner Full Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. VEMULA SITA"
                                value={ap.name || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'name', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Principal Relative</label>
                              <div className="flex gap-1">
                                <select
                                  value={ap.relation || 'S/o'}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'relation', e.target.value, setter)}
                                  className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-medium"
                                >
                                  <option value="S/o">S/o</option>
                                  <option value="W/o">W/o</option>
                                  <option value="D/o">D/o</option>
                                </select>
                                <input
                                  type="text"
                                  placeholder="Relative Name"
                                  value={ap.relativeName || ''}
                                  onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'relativeName', e.target.value, setter)}
                                  className="w-full px-2 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700">Principal Age</label>
                              <input
                                type="number"
                                placeholder="e.g. 48"
                                value={ap.age || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'age', e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-700">Principal Address (Village Name Only)</label>
                              <input
                                type="text"
                                placeholder="Village Name (e.g. SIRCILLA)"
                                value={ap.address || ''}
                                onChange={(e) => updateGpaSubPerson(parties, index, 'additionalPrincipals', subIdx, 'address', e.target.value, setter)}
                                onBlur={(e) => handleGpaSubAddressBlur(parties, index, 'additionalPrincipals', subIdx, e.target.value, setter)}
                                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-medium uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addGpaSubPerson(parties, index, 'additionalPrincipals', setter)}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Principal / Actual Owner</span>
                      </button>
                    </div>
                  </div>
                )}

              </div>
            );
          })}

          {/* Bottom Add Party Button */}
          <button
            type="button"
            onClick={() => addParty(parties, setter)}
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:text-slate-900 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Another {isExec ? 'Executant / Seller (2A)' : 'Claimant / Purchaser (2B)'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div id="section-parties-details" className="space-y-6">
      {/* Upload Document Banner for Quick Party Auto-Fill */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rose-700" />
            <h3 className="text-xs font-bold text-slate-900">
              Auto-Extract All Executants (2A) & Claimants (2B) from Document
            </h3>
          </div>
          <span className="text-[10px] bg-slate-100 text-slate-700 border border-slate-200/80 font-semibold px-2 py-0.5 rounded-md">
            Multiple Parties Supported
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-[#F8FAFC] border border-dashed border-slate-300 hover:border-rose-700/60 rounded-lg cursor-pointer hover:bg-rose-50/30 transition-all text-xs font-semibold text-slate-700 ${isUploadingDoc ? 'opacity-70 pointer-events-none' : ''}`}>
            {isUploadingDoc ? (
              <>
                <Loader2 className="w-4 h-4 text-rose-700 animate-spin" />
                <span>Extracting all Executants & Claimants from Document...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4 text-rose-700" />
                <span>Upload Word (.docx), PDF, or Deed Image to Auto-Fill All Parties (2A & 2B)</span>
              </>
            )}
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.rtf,image/jpeg,image/png,image/webp,image/*"
              onChange={handleDocumentFileUpload}
              className="hidden"
              disabled={isUploadingDoc}
            />
          </label>
        </div>

        {extractedFeedback && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{extractedFeedback}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderPartyList(executant, "executant", "2A. Executant / Seller Details", "Party who is executing/selling the property (All joint owners/sellers)", UserCheck, "bg-slate-900", "text-white")}
        {renderPartyList(claimant, "claimant", "2B. Claimant / Purchaser Details", "Party in whose favor the document is executed (All joint purchasers)", Users, "bg-rose-50", "text-rose-700")}
      </div>
    </div>
  );
};
