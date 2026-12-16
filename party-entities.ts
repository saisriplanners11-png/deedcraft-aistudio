import { personalAddress } from './party-address';
import { ageFrom } from './party-age';
import { deedDate, deedAadhaar, deedMobile } from './deed-format';
import { partyEntityFields, type PartyRepresentative, type PartyPeople, type PartyType } from './fields';
import { entityExtensionClauses } from './template-identity-extensions';

export type PartySide = 'executant' | 'claimant';

/** Suggestions only: existing and custom designations remain valid. */
export function representativeDesignationOptions(partyType: string): string[] {
  switch (partyType) {
    case 'Firm / LLP': return ['Managing Partner', 'Partner', 'Designated Partner', 'Authorised Signatory', 'Authorised Representative'];
    case 'Society / Association':
    case 'Society / Trust': return ['President', 'Vice President', 'Member', 'Secretary', 'Joint Secretary', 'General Secretary', 'Treasurer', 'Managing Trustee', 'Trustee', 'Authorised Signatory', 'Authorised Representative'];
    case 'Bank': return ['Branch Manager', 'Manager', 'Authorised Signatory', 'Authorised Representative'];
    case 'Company': return ['Managing Director', 'Director', 'Whole-time Director', 'Chairperson', 'Chief Executive Officer', 'Company Secretary', 'Branch Manager', 'Authorised Signatory', 'Authorised Representative'];
    default: return ['Karta', 'Manager', 'Authorised Signatory', 'Authorised Representative'];
  }
}

export const isEntity = (values: Record<string, string>, side: PartySide) => ['Bank', 'Firm / LLP', 'Company', 'Society / Association', 'Society / Trust', 'Local Bodies', 'Others / HUF'].includes(values[side + 'PartyType']);
export function partyDisplayName(values: Record<string, string>, side: PartySide): string {
  if (values[side + 'PartyType'] === 'Local Bodies') return values[side + 'LocalBodyName'] || '';
  if (side === 'claimant' && (values.claimantPartyType || '').startsWith('Guardian') && values.claimantWardName) return values.claimantWardName;
  const name = values[side + (isEntity(values, side) ? 'EntityName' : 'Name')] ||
    (values[side + 'PartyType'] === 'Bank' ? values[side + 'Name'] : '') || '';
  return isEntity(values, side) ? name.toLocaleUpperCase('en-IN') : name;
}
export function entityRequiredFields(side: PartySide, type: PartyType): string[] {
  if (type === 'Local Bodies') return partyEntityFields(side, type).map(field => field.id);
  if (type === 'Bank') return [side + 'EntityName'];
  const suffixes = ['EntityName', 'EntityMobile', 'EntityNature', 'EntityAddress', 'EntityState', 'EntityDistrict', 'EntityMandal', 'EntityVillage', 'EntityHNo', 'EntityPinCode'];
  if (type === 'Society / Association' || type === 'Society / Trust') suffixes.push('SocietyRegistrationNo', 'SocietyRegistrationDate', 'SocietyClassification', 'SocietyRegisteredAct', 'SocietyRegistrarOffice', 'SocietyTenureFrom', 'SocietyTenureTo');
  else if (type === 'Firm / LLP' || type === 'Company') suffixes.push('EntityIdProof', 'EntityIdProofNo');
  return suffixes.map(s => side + s);
}
export function activePartyFields(values: Record<string, string>, side: PartySide): string[] {
  return isEntity(values, side) ? partyEntityFields(side, values[side + 'PartyType'] as PartyType).filter(f => !f.hidden).map(f => f.id) : [];
}
const date = deedDate;
export function entityRecital(values: Record<string, string>, side: PartySide, people: PartyPeople): string {
  const v = (suffix: string) => (values[side + suffix] || '').trim();
  const type = v('PartyType');
  if (type === 'Local Bodies') {
    const designation = v('LocalBodyOfficerDesignation') || '____';
    const name = v('LocalBodyName') || '____';
    const place = v('LocalBodyPlace') || '____';
    return `THE ${designation}, ${name}, ${place}, duly authorized to act for and on behalf of the said ${name}`;
  }
  const company = type === 'Company'; const firm = type === 'Firm / LLP'; const society = type === 'Society / Association' || type === 'Society / Trust';
  const parts = [v('EntityName') || partyDisplayName(values, side) || '____'];
  const add = (label: string, value: string) => { if (value) parts.push(label + value); };
  add('(CIN No. ', (company ? v('CompanyCin') : firm ? v('FirmCin') : '') ? (company ? v('CompanyCin') : v('FirmCin')) + ')' : '');
  add('DIN No. ', company ? v('CompanyDin') : firm ? v('FirmDin') : '');
  add('Registration No. ', firm ? v('FirmRegistrationNo') : society ? v('SocietyRegistrationNo') : type === 'Others / HUF' ? v('OtherRegistrationNo') : '');
  add('registered under ', society ? v('SocietyRegisteredAct') : '');
  add('registered on ', date(society ? v('SocietyRegistrationDate') : v('EntityIncorporationDate')));
  add('with ', society ? v('SocietyRegistrarOffice') : firm ? v('FirmRegistrarOffice') : '');
  add('PAN No. ', v('EntityPan'));
  const office=v('EntityAddress').replace(/^(?:having (?:its |the )?)?(?:registered\s*(?:\/\s*principal)?\s*office)(?:\s*address)?\s*(?:at|:)?\s*/i,'');
  const structuredOffice=personalAddress(values,side+'Entity');
  add('having its registered / principal office at ', office || structuredOffice);
  if(office && structuredOffice){
    const normalize=(text:string)=>text.replace(/[\s,.:;-]+/g,'').toLocaleLowerCase('en-IN');
    const remainder=Object.fromEntries(['HNo','Locality','Village','Mandal','District','State','PinCode'].map(suffix=>[side+'Entity'+suffix,normalize(office).includes(normalize(v('Entity'+suffix)))?'':v('Entity'+suffix)]));
    add('office address particulars: ',personalAddress(remainder,side+'Entity'));
  }
  if (v('EntityCommunicationSame') !== 'Yes' && v('EntityCommunicationAddress') !== v('EntityAddress')) add('communication address: ', v('EntityCommunicationAddress'));
  add('having a branch office at ', v('EntityBranchOffice'));
  add('nature of business / society: ', v('EntityNature'));
  add('partnership deed No. ', firm ? v('FirmDeedNo') : '');
  add('partnership deed dated ', firm ? date(v('FirmDeedDate')) : '');
  add('GSTIN ', firm ? v('FirmGstin') : '');
  add('acting under authorization ', company ? v('CompanyBoardResolution') : firm ? v('FirmAuthority') : society ? v('SocietyResolutionNo') : v('OtherAuthority'));
  parts.push(...entityExtensionClauses(values, side));
  const reps = people.representatives.map(representativeRecital);
  if (reps.length) parts.push('represented by\n' + reps.join('\n'));
  return parts.join(', ');
}

export function representativeRecital(p: PartyRepresentative): string {
  const designation = p.designation.trim().replace(/[:\s]+$/, '');
  const text = [(designation ? designation + ': ' : '') + (p.name || '____')];
  if (p.relationName) text.push([p.relation, p.relationName].filter(Boolean).join(' '));
  const age = p.dob ? ageFrom(p.dob) : p.age;
  if (age) text.push('aged ' + age + ' years');
  if (p.dob) text.push('(DOB: ' + date(p.dob) + ')');
  const address = personalAddress({ HNo:p.hNo, Locality:p.locality, Village:p.village, Mandal:p.mandal, District:p.district, State:p.state, PinCode:p.pinCode });
  if (address) text.push('R/o ' + address);
  if (p.aadhaar) text.push('Aadhaar No. ' + deedAadhaar(p.aadhaar));
  if (p.pan) text.push('PAN No. ' + p.pan);
  const mobile = deedMobile(p.mobile);
  if (mobile) text.push('Mobile No. ' + mobile);
  return text.filter(Boolean).join(', ');
}
