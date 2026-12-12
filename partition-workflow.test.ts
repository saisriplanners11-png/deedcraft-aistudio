import { describe, expect, it } from 'vitest';
import { stepsFor, normalizeWorkflowStep } from './workflow-steps';
describe('Partition workflow order', () => {
  it('matches the prototype order with document sets and one party list', () => {
    const steps = stepsFor('Partition');
    expect(steps.map((step) => step.id)).toEqual([0, 1, 2, 3, 4, 6, 5, 8, 9, 10]);
    expect(steps[5].label).toBe('Partitioner Details');
    expect(steps[6].label).toBe('Document sets');
    expect(normalizeWorkflowStep('partition', 7)).toBe(6);
  });
});
