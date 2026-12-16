import React, { createContext, useContext } from 'react';
import type { MissingDetail } from './logic';
import { PlacementRecordContext } from './template-placement-context';

export const FieldIssues = createContext<{
  issues: readonly MissingDetail[];
  stepKey: string;
  continued: boolean;
  touched: ReadonlySet<string>;
  touch: (key: string) => void;
} | null>(null);
export const FieldIssueRecord = createContext<string | undefined>(undefined);

export function useFieldIssue(fieldId?: string, recordKey?: string) {
  const review = useContext(FieldIssues);
  const placement = useContext(PlacementRecordContext);
  const recordId = useContext(FieldIssueRecord) ?? placement.id;
  const issue = review?.issues.find(({ target, id }) => {
    if (target) return target.fieldId === fieldId &&
      (target.recordId ?? target.propertyId ?? recordId) === recordId;
    return recordId === 'primary' && id === fieldId;
  });
  const key = JSON.stringify([review?.stepKey, recordKey ?? placement.scope, recordId, fieldId]);
  return {
    issue,
    show: review ? review.continued || review.touched.has(key) : false,
    onBlur: () => review?.touch(key),
  };
}

export function FieldIssueHint({ id, children }: { id?: string; children: React.ReactNode }) {
  return <small className="field-issue-hint" id={id}>{children}</small>;
}
