import { describe, expect, it } from 'vitest';
import { initialState } from './logic';
import { appStateFor, draftReducer, newDraft } from './source-draft';
import { guidedPlanFromDraft, isGuidedPlan } from './guided-reference-integration';
import { syncPlanWithDeed } from './step13-reference-plan/src/draft-sync';
import { PartiesForm } from './step13-reference-plan/src/components/PartiesForm';
import { emptySaleAuthority } from './sale-options';
import { SAMPLE_TEMPLATES } from './step13-reference-plan/src/components/SavedPlansModal';
import { stepsFor, adjacentWorkflowStep } from './workflow-steps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PropertyDetailsForm } from './step13-reference-plan/src/components/PropertyDetailsForm';

describe('guided plan workspace', () => {
  it('does not display or enable the exported sample house for an empty property', () => {
    const seed = guidedPlanFromDraft(initialState, 'primary');
    const html = renderToStaticMarkup(createElement(PropertyDetailsForm, {
      property: seed.property, boundaries: seed.boundaries, onChange: () => {},
    }));
    expect(html).not.toContain('1 House(s) Enabled');
    expect(html).not.toContain('value="1172"');
    expect(html).not.toContain('value="508/B"');
  });
  it('keeps each schedule separate without introducing sample facts', () => {
    let draft = newDraft();
    draft = draftReducer(draft, { type: 'add-property', id: 'second' });
    for (const [key, value] of Object.entries({
      'property|primary|surveyNo': 'FIRST/123',
      'property|second|surveyNo': 'SECOND/456',
      'property|primary|boundaryNorth': 'Road',
      'property|primary|dimensionNorth': '21 ft',
      'property|second|boundaryEast': 'Plot 20',
      'property|second|dimensionEast': '42 ft',
    })) draft = draftReducer(draft, { type: 'manual', key, value });
    const state = appStateFor(draft);
    const first = guidedPlanFromDraft(state, 'primary');
    const second = guidedPlanFromDraft(state, 'second');
    expect(first.property.surveyNo).toBe('FIRST/123');
    expect(second.property.surveyNo).toBe('SECOND/456');
    expect(first.id).not.toBe(second.id);
    expect(first.boundaries).toMatchObject({ northBoundary: 'Road', northDim: { raw: '21 ft', normalized: 21 }, eastDim: { raw: '' } });
    expect(second.boundaries).toMatchObject({ eastBoundary: 'Plot 20', eastDim: { raw: '42 ft', normalized: 42 }, northDim: { raw: '' } });
    expect(first.boundaries.roadSides).toEqual([]);
    expect(first.property.areaSqYards).toBe('');
    expect(first.claimant[0].name).toBe('');
    first.property.surveyNo = 'PLAN ONLY';
    expect(second.property.surveyNo).toBe('SECOND/456');
    expect(state.form.surveyNo).toBe('FIRST/123');
  });


  it('automatically replaces deed facts and keeps drawing controls, uploads and plan-only dimensions', () => {
    const plan = structuredClone(SAMPLE_TEMPLATES[0]);
    plan.boundaries.deedMatterScale = 135;
    plan.boundaries.partiesScale = 115;
    plan.boundaries.mapRotation = 270;
    plan.sketchImage = 'data:image/png;base64,sample';
    const west = plan.boundaries.westDim;
    const firstSeed = guidedPlanFromDraft({ ...initialState, form: {
      ...initialState.form, surveyNo: 'సర్వే/21A', boundaryNorth: 'Road', dimensionNorth: '25 ft',
      executantName: 'Seller', claimantName: 'Buyer',
    } }, 'primary');
    const first = syncPlanWithDeed(plan, firstSeed);
    expect(first.property.surveyNo).toBe('సర్వే/21A');
    expect(first.executant[0].name).toBe('Seller');
    expect(first.boundaries).toMatchObject({ mapRotation: 270, deedMatterScale: 135, partiesScale: 115, northBoundary: 'Road', northDim: { raw: '25 ft' }, westDim: west });
    expect(first.sketchImage).toBe(plan.sketchImage);
    const edited = { ...first, property: { ...first.property, village: 'Plan Village' }, executant: first.executant.map(party => ({ ...party, name: 'Plan Seller' })) };
    expect(syncPlanWithDeed(edited, firstSeed)).toBe(edited);
    const updated = guidedPlanFromDraft({ ...initialState, form: { ...initialState.form, surveyNo: 'EDIT/2', boundaryNorth: 'Road', dimensionNorth: '25 ft', executantName: 'Seller', claimantName: 'Updated Buyer' } }, 'primary');
    const merged = syncPlanWithDeed(edited, updated);
    expect(merged.property).toMatchObject({ village: 'Plan Village', surveyNo: 'EDIT/2' });
    expect(merged.executant[0].name).toBe('Plan Seller');
    const cleared = guidedPlanFromDraft(initialState, 'primary');
    const second = syncPlanWithDeed(first, cleared);
    expect(second.executant[0].name).toBe('');
    expect(second.property.surveyNo).toBe('');
    expect(second.boundaries.northDim.raw).toBe('');
    expect(second.boundaries.westDim).toEqual(west);
    expect(syncPlanWithDeed(second, cleared)).toBe(second);
    expect(SAMPLE_TEMPLATES.every(isGuidedPlan)).toBe(true);
  });

  it('keeps GPA principals and attorneys in draft order and resolves associations by ID', () => {
    const state = { ...initialState, deedType: 'Sale', draft: 'Sale Deed by GPA Holder', saleDocument: 'gpa' as const,
      primaryExecutantId: 'p1',
      form: { ...initialState.form, executantName: 'Same Name', executantRelation: '' },
      additionalExecutants: [{ id: 'p2', docNames: [], values: { executantName: 'Same Name', executantRelation: 'D/O' } }],
      saleAuthority: { ...emptySaleAuthority(), executantOrder: ['a2', 'p1', 'a1', 'p2'], attorneys: [
        { id: 'a1', principalIds: ['p2'], values: { Name: 'First Attorney', Gender: 'Female' } },
        { id: 'a2', principalIds: ['p1', 'p2'], values: { Name: 'Second Attorney' } },
      ] },
    };
    const seed = guidedPlanFromDraft(state, 'primary');
    expect(seed.deedVariant).toBe('Sale Deed by GPA Holder');
    expect(seed.deedParties?.slice(0, 4).map(party => party.id)).toEqual(['a2', 'p1', 'a1', 'p2']);
    expect(seed.executant[0].additionalPrincipals?.map(party => party.relation)).toEqual(['', 'D/O']);
    expect(seed.executant[2]).toMatchObject({ representativeName: 'First Attorney', additionalPrincipals: [{ relation: 'D/O' }] });
    const html = renderToStaticMarkup(createElement(PartiesForm, { executant: seed.executant, claimant: seed.claimant, witnesses: seed.witnesses,
      onExecutantChange: () => {}, onClaimantChange: () => {}, onWitnessesChange: () => {} }));
    expect(html).toContain('value="First Attorney"');
    expect(html).not.toContain('Additional party details');
    const updated = guidedPlanFromDraft({ ...state, additionalExecutants: [],
      saleAuthority: { ...state.saleAuthority, attorneys: [state.saleAuthority.attorneys[1]], executantOrder: ['p1', 'a2'] },
    }, 'primary');
    expect(syncPlanWithDeed(seed, updated).deedParties?.filter(party => party.side !== 'claimant').map(party => party.id)).toEqual(['p1', 'a2']);
  });

  it('retains two guardians on a minor and a guardian shared with another minor', () => {
    const seed = guidedPlanFromDraft({ ...initialState, primaryClaimantId: 'm1',
      form: { ...initialState.form, claimantName: 'Minor A', claimantPartyType: 'Minor', claimantGuardianIds: 'g2,g1' },
      additionalClaimants: [
        { id: 'g1', docNames: [], values: { claimantName: 'Guardian A', claimantPartyType: 'Guardian', claimantGuardianRelationship: 'Grand Father' } },
        { id: 'm2', docNames: [], values: { claimantName: 'Minor B', claimantPartyType: 'Minor', claimantGuardianIds: 'g1' } },
        { id: 'g2', docNames: [], values: { claimantName: 'Guardian B', claimantPartyType: 'Guardian', claimantGuardianRelationship: 'Mother' } },
      ],
    }, 'primary');
    expect(seed.claimant.map(party => party.name)).toEqual(['Minor A', 'Guardian A', 'Minor B', 'Guardian B']);
    expect(seed.claimant[0]).toMatchObject({ partyType: 'minor', representativeName: 'Guardian B', additionalGuardians: [{ name: 'Guardian A', capacity: 'Grand Father' }] });
    expect(seed.claimant[2]).toMatchObject({ partyType: 'minor', representativeName: 'Guardian A' });
    expect(seed.deedParties?.find(party => party.id === 'm1')?.guardianIds).toEqual(['g2', 'g1']);
  });


  it.each([10, 11, 12])('restores saved plan position %i in the remaining workspace', step => {
    const saved = { ...newDraft(), workflowVersion: 3 as const, step, manual: { 'property|primary|surveyNo': 'RETAIN/123' } };
    const restored = draftReducer(newDraft(), { type: 'load', draft: saved });
    expect(restored.step).toBe(10);
    expect(restored.manual).toEqual(saved.manual);
    expect(stepsFor('sale').slice(-2).map(step => step.id)).toEqual([9, 10]);
    expect(stepsFor('gift').slice(-2).map(step => step.id)).toEqual([9, 10]);
    expect(adjacentWorkflowStep('sale', 9, 1)).toBe(10);
    expect(adjacentWorkflowStep('sale', 10, -1)).toBe(9);
    expect(adjacentWorkflowStep('sale', 10, 1)).toBe(10);
  });
});
