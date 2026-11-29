import {describe,it,expect} from 'vitest';
import {personalAddress} from './party-address';
describe('personal addresses',()=>{
 it('uses the Sale address order and conditional wording',()=>{
 expect(personalAddress({HNo:'30',Locality:'Officer Colony',Village:'Sircilla',Mandal:'Sircilla',District:'Rajanna',State:'Telangana',PinCode:'505301'})).toBe('H.No.30, Officer Colony, Sircilla Village, Sircilla Mandal, District:Rajanna, State:Telangana, Pin Code:505301');
 expect(personalAddress({Locality:'green PARK',State:'Telangana'})).toBe('green PARK, State:Telangana');
 expect(personalAddress({})).toBe('');
 });
 it('does not duplicate entered labels or suffixes',()=>{
 expect(personalAddress({HNo:'H.No.30',Village:'Sample Village',Mandal:'Sample Mandal',District:'District:Example'})).toBe('H.No.30, Sample Village, Sample Mandal, District:Example');
 });
});
