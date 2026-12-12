import { useState, type Dispatch } from 'react';
import type { Action, Draft } from './source-draft';
import { fieldKey } from './source-draft';
import { partitionScheduleLetter, partitionValuation, isCashSchedule, partitionCashErrors, partitionSetName, partitionDocumentSets, partitionSetCount, partitionSetLimit, type PartitionCashSettlement } from './partition';
import { formatDeedAmount } from './deed-money';
import type { AppState } from './logic';
import { scheduleRecords } from './logic';
import './partition-workspace.css';

export function PartitionWorkspace({
  draft,
  state,
  dispatch,
  step,
  onNavigate,
}: {
  draft: Draft;
  state: AppState;
  dispatch: Dispatch<Action>;
  step: number;
  onNavigate: (step: number) => void;
}) {
  const schedules = draft.partitionData?.schedules || [];
  const [copySource, setCopySource] = useState('');
  const [copyTarget, setCopyTarget] = useState('');
  const properties = scheduleRecords(state);
  const active =
    schedules.find((schedule) => schedule.id === draft.partitionData?.selectedScheduleId) ||
    schedules.find((schedule) => schedule.partIds.includes(draft.activePropertyId)) || schedules[0];
  const name = (id: string) =>
    id === (state.primaryExecutantId || 'primary')
      ? state.form.executantName
      : state.additionalExecutants.find((record) => record.id === id)?.values.executantName;
  const valuation = partitionValuation(
    draft.partitionData || { schedules: [], familyRelationship: '' },
    Object.fromEntries(
      properties.map((record) => [record.id, record.values.partitionDeclaredValue || '']),
    ),
  );
  const amount = (paise: bigint | null) =>
    paise === null
      ? 'Value pending'
      : '₹' + formatDeedAmount(`${paise / 100n}.${String(paise % 100n).padStart(2, '0')}`);
  const update = (data: NonNullable<Draft['partitionData']>) =>
    dispatch({ type: 'partition-data', value: data });
  const updateCash = (patch: Partial<PartitionCashSettlement>) => {
    if (!active) return;
    update({ ...draft.partitionData!, schedules: schedules.map(schedule => schedule.id === active.id
      ? { ...schedule, cashSettlement: { amount: '', payerIds: [], status: '', method: '', date: '', reference: '', ...schedule.cashSettlement, ...patch } }
      : schedule) });
  };
  const addParty = () =>
    dispatch({ type: 'add-party', role: 'executant', record: crypto.randomUUID() });
  const titleRecords = (state.linkRecordsBySchedule[draft.activePropertyId] || []).filter(
    (record) => record.values.linkDocNo,
  );
  const sourceRecordId = titleRecords.some((record) => record.id === copySource)
    ? copySource
    : titleRecords[0]?.id || '';
  return (
    <section className="panel partition-workspace" aria-label="Partition allotments">
      {step === 0 && (
        <>
          <div className="partition-heading">
            <div>
              <h2>Parties & their schedules</h2>
              <p>Each party receives one schedule with any number of property parts.</p>
            </div>
            <button type="button" onClick={addParty}>
              Add party
            </button>
          </div>
          {schedules.map((schedule, index) => (
            <div className="partition-party-row" key={schedule.id}>
              <div>
                <strong>
                  Party {index + 1} · Schedule {partitionScheduleLetter(index)}
                </strong>
                <label className="field">
                  <span>Full name</span>
                  <input
                    aria-label={`Party ${index + 1} full name`}
                    value={name(schedule.partitionerId) || ''}
                    onChange={(event) =>
                      dispatch({
                        type: 'manual',
                        key: fieldKey('executant', schedule.partitionerId, 'executantName'),
                        value: event.target.value,
                      })
                    }
                  />
                </label>
                <small>
                  {isCashSchedule(schedule) ? 'Cash settlement' : `${schedule.partIds.length} property part(s)`} ·{' '}
                  {amount(valuation.totals[index]?.paise ?? null)}
                </small>
              </div>
              <div className="partition-actions">
                <label className="field"><span>Allotment for Party {index + 1}</span>
                  <select aria-label={`Allotment for Party ${index + 1}`} value={schedule.allotmentType || 'property'} onChange={event => {
                    const allotmentType = event.target.value as 'property' | 'cash';
                    update({ ...draft.partitionData!, selectedScheduleId: schedule.id, schedules: schedules.map(item => item.id === schedule.id ? { ...item, allotmentType } : item) });
                    if (allotmentType === 'property') dispatch({ type: 'partition-select-schedule', id: schedule.id });
                  }}><option value="property">Property</option><option value="cash">Cash settlement</option></select>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'partition-select-schedule', id: schedule.id });
                    onNavigate(3);
                  }}
                >
                  Open schedule
                </button>
                <button type="button" onClick={() => onNavigate(6)}>
                  Edit party
                </button>
                <button
                  type="button"
                  disabled={schedules.length <= 2}
                  onClick={() => {
                    if (window.confirm('Remove this party, their schedule and its property parts?'))
                      dispatch({
                        type: 'remove-party',
                        role: 'executant',
                        record: schedule.partitionerId,
                      });
                  }}
                >
                  Remove party
                </button>
              </div>
            </div>
          ))}
        </>
      )}
      {step === 2 && (
        <div>
          <h2>Deed execution details</h2>
          {(['executionSro', 'executionDistrict', 'executionState'] as const).map((key, index) => (
            <label className="field" key={key}>
              <span>{['Execution SRO', 'Execution district', 'Execution state'][index]}</span>
              <input
                value={draft.partitionData?.[key] || ''}
                onChange={(event) => update({ ...draft.partitionData!, [key]: event.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      <div className="partition-tabs" aria-label="Partition schedules">
        {schedules.map((schedule, index) => (
          <button
            type="button"
            key={schedule.id}
            aria-pressed={active?.id === schedule.id}
            className={active?.id === schedule.id ? 'primary' : 'quiet'}
            onClick={() => dispatch({ type: 'partition-select-schedule', id: schedule.id })}
          >
            Schedule {partitionScheduleLetter(index)} ·{' '}
            {name(schedule.partitionerId) || `Party ${index + 1}`}
          </button>
        ))}
      </div>
      {active && isCashSchedule(active) && (
        <div className="partition-cash">
          <h2>Schedule {partitionScheduleLetter(schedules.indexOf(active))} — Cash settlement</h2>
          <p>{name(active.partitionerId) || 'This party'} receives money instead of property under this deed. Saved property details are retained for switching back.</p>
          <label className="field"><span>Cash settlement amount (₹)</span><input aria-label="Cash settlement amount (₹)" inputMode="decimal" value={active.cashSettlement?.amount || ''} onChange={event => updateCash({ amount: event.target.value })} /></label>
          <fieldset><legend>Paying partitioner(s)</legend>{schedules.filter(schedule => schedule.partitionerId !== active.partitionerId).map(schedule => <label key={schedule.id}><input type="checkbox" checked={active.cashSettlement?.payerIds.includes(schedule.partitionerId) || false} onChange={event => updateCash({ payerIds: event.target.checked ? [...(active.cashSettlement?.payerIds || []), schedule.partitionerId] : (active.cashSettlement?.payerIds || []).filter(id => id !== schedule.partitionerId) })} />{name(schedule.partitionerId) || `Party ${schedules.indexOf(schedule) + 1}`}</label>)}</fieldset>
          <label className="field"><span>Settlement status</span><select aria-label="Settlement status" value={active.cashSettlement?.status || ''} onChange={event => updateCash({ status: event.target.value as PartitionCashSettlement['status'] })}><option value="">Choose status</option><option value="paid">Received</option><option value="payable">Payable</option></select></label>
          <label className="field"><span>Payment method</span><select aria-label="Cash settlement payment method" value={active.cashSettlement?.method || ''} onChange={event => updateCash({ method: event.target.value })}><option value="">Choose method</option>{['Cash', 'RTGS', 'NEFT', 'UPI', 'Cheque', 'DD', 'Through Bank'].map(method => <option key={method}>{method}</option>)}</select></label>
          <label className="field"><span>{active.cashSettlement?.status === 'payable' ? 'Due date (optional)' : 'Payment date'}</span><input aria-label="Cash settlement date" type="date" value={active.cashSettlement?.date || ''} onChange={event => updateCash({ date: event.target.value })} /></label>
          <label className="field"><span>Payment reference / cheque number</span><input aria-label="Cash settlement reference" value={active.cashSettlement?.reference || ''} onChange={event => updateCash({ reference: event.target.value })} /></label>
          {partitionCashErrors(draft.partitionData!).filter(error => error.startsWith(`Schedule ${partitionScheduleLetter(schedules.indexOf(active))} `)).map(error => <p role="status" key={error}>{error}</p>)}
        </div>
      )}
      {!active || !isCashSchedule(active) ? <>
      <div className="partition-tabs" aria-label="Schedule parts">
        {active?.partIds.map((id, index) => {
          const record = properties.find((property) => property.id === id);
          return (
            <button
              type="button"
              key={id}
              aria-pressed={draft.activePropertyId === id}
              className={draft.activePropertyId === id ? 'primary' : 'quiet'}
              onClick={() => dispatch({ type: 'active-property', id })}
            >
              Part {index + 1} · {record?.category || 'Choose property type'}{' '}
              {record?.values.village || ''}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => dispatch({ type: 'add-property', id: crypto.randomUUID() })}
        >
          Add part
        </button>
      </div>
      {step === 2 && (
        <label className="field">
          <span>Local body name for this part</span>
          <input
            value={
              properties.find((record) => record.id === draft.activePropertyId)?.values
                .partitionLocalBodyName || ''
            }
            onChange={(event) =>
              dispatch({
                type: 'manual',
                key: fieldKey('property', draft.activePropertyId, 'partitionLocalBodyName'),
                value: event.target.value,
              })
            }
          />
        </label>
      )}
      {step === 1 && titleRecords.length > 0 && (
        <div className="partition-copy">
          <h3>Reuse a title reference</h3>
          <p>
            The copied record can be edited independently. Its original uploaded evidence stays with
            the source part.
          </p>
          <label className="field">
            <span>Title reference</span>
            <select value={sourceRecordId} onChange={(event) => setCopySource(event.target.value)}>
              {titleRecords.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.values.linkDocNo}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Copy to property part</span>
            <select value={copyTarget} onChange={(event) => setCopyTarget(event.target.value)}>
              <option value="">Choose a part</option>
              {schedules.flatMap((schedule, index) =>
                isCashSchedule(schedule) ? [] : schedule.partIds
                  .filter((id) => id !== draft.activePropertyId)
                  .map((id) => (
                    <option key={id} value={id}>
                      Schedule {partitionScheduleLetter(index)} · Part{' '}
                      {schedule.partIds.indexOf(id) + 1}
                    </option>
                  )),
              )}
            </select>
          </label>
          <button
            type="button"
            disabled={!copyTarget}
            onClick={() => {
              dispatch({ type: 'partition-copy-title', sourceRecordId, targetPartId: copyTarget });
              setCopyTarget('');
            }}
          >
            Copy title reference
          </button>
        </div>
      )}
      {step === 3 && active && (
        <div className="partition-actions">
          <button
            type="button"
            disabled={active.partIds.indexOf(draft.activePropertyId) <= 0}
            onClick={() => dispatch({ type: 'partition-move-part', direction: -1 })}
          >
            Move part up
          </button>
          <button
            type="button"
            disabled={active.partIds.indexOf(draft.activePropertyId) === active.partIds.length - 1}
            onClick={() => dispatch({ type: 'partition-move-part', direction: 1 })}
          >
            Move part down
          </button>
          <button
            type="button"
            disabled={active.partIds.length <= 1}
            onClick={() => {
              if (window.confirm('Remove this property part and its linked records?'))
                dispatch({
                  type: 'remove-record',
                  role: 'property',
                  record: draft.activePropertyId,
                });
            }}
          >
            Remove part
          </button>
        </div>
      )}
      </> : null}
      {properties
        .filter((property) => !schedules.some((schedule) => schedule.partIds.includes(property.id)))
        .map((property) => (
          <label className="field" key={property.id}>
            <span>Assign existing property {property.values.village || property.id}</span>
            <select
              value=""
              onChange={(event) => {
                const id = event.target.value;
                if (id)
                  update({
                    ...draft.partitionData!,
                    schedules: schedules.map((schedule) =>
                      schedule.id === id
                        ? { ...schedule, partIds: [...schedule.partIds, property.id] }
                        : schedule,
                    ),
                  });
              }}
            >
              <option value="">Choose party’s schedule</option>
              {schedules.map((schedule, index) => !isCashSchedule(schedule) && (
                <option key={schedule.id} value={schedule.id}>
                  Schedule {partitionScheduleLetter(index)} ·{' '}
                  {name(schedule.partitionerId) || `Party ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
        ))}
      {[4, 8, 9].includes(step) && (
        <div className="partition-values">
          <h2>Allotment overview</h2>
          {schedules.map((schedule, index) => (
            <div className="partition-total" key={schedule.id}>
              <span>
                Schedule {partitionScheduleLetter(index)} ·{' '}
                {name(schedule.partitionerId) || `Party ${index + 1}`}
                <small>{isCashSchedule(schedule) ? 'Cash settlement' : `${schedule.partIds.length} parts`}</small>
              </span>
              <strong>{amount(valuation.totals[index]?.paise ?? null)}</strong>
            </div>
          ))}
          <p>
            Schedule totals include property values or the cash settlement amount. The highest whole schedule is excluded; ties exclude the earliest displayed schedule.
          </p>
          <p>
            Excluded highest-valued schedule{' '}
            <strong>
              {valuation.excludedScheduleId
                ? partitionScheduleLetter(
                    schedules.findIndex((schedule) => schedule.id === valuation.excludedScheduleId),
                  )
                : 'Pending complete values'}
            </strong>
          </p>
          <p>
            Chargeable schedules <strong>{valuation.chargeableDescription || 'Pending'}</strong> ·{' '}
            <strong>{amount(valuation.chargeablePaise)}</strong>
          </p>
          {valuation.errors.map((error) => (
            <p role="status" key={error}>
              {error}
            </p>
          ))}
        </div>
      )}
      {step === 6 && draft.variantId === 'family-partition' && (
        <label className="field">
          <span>Relationship between the partitioners</span>
          <textarea
            value={draft.partitionData?.familyRelationship || ''}
            onChange={(event) =>
              update({ ...draft.partitionData!, familyRelationship: event.target.value })
            }
          />
        </label>
      )}
      {step === 5 && <>
        <label className="field"><span>Total number of sets</span><input aria-label="Number of sets" readOnly value={partitionDocumentSets(draft.partitionData!).length} /></label>
        {schedules.map((schedule, index) => <fieldset key={schedule.id}>
          <legend>Party {index + 1} · Schedule {partitionScheduleLetter(index)} · document sets retained</legend>
          <label className="field"><span>Number of sets for Party {index + 1}</span>
            <select aria-label={`Number of sets for Party ${index + 1}`} value={partitionSetCount(schedule)} onChange={event => update({ ...draft.partitionData!, schedules: schedules.map(item => item.id === schedule.id ? { ...item, documentSetCount: Number(event.target.value) } : item) })}>
              {!partitionSetLimit(schedule) && <option value={0}>No property parts assigned</option>}
              {Array.from({ length: partitionSetLimit(schedule) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
          <p>{isCashSchedule(schedule) ? 'Cash-only allotment: one document set.' : !schedule.partIds.length ? 'Add a property part to create document sets.' : `Defaults to ${schedule.partIds.length} property part(s). Choose between 1 and ${partitionSetLimit(schedule)} sets.`}</p>
          {schedule.documentSetCount !== undefined && <button type="button" onClick={() => update({ ...draft.partitionData!, schedules: schedules.map(item => item.id === schedule.id ? { ...item, documentSetCount: undefined } : item) })}>Use default for Party {index + 1}</button>}
          <label className="field"><span>Set name for Party {index + 1}</span><input aria-label={`Set name for Party ${index + 1}`} readOnly value={partitionSetName(index)} /></label>
          <p>{partitionSetCount(schedule)} {partitionSetName(index)} {partitionSetCount(schedule) === 1 ? 'set' : 'sets'} retained by Party {index + 1}.</p>
        </fieldset>)}
      </>}
    </section>
  );
}
