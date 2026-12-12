import type { Action, Draft } from './source-draft';
import { partitionSetName } from './partition';

const uid = () => crypto.randomUUID();
export function synchronizePartition(
  draft: Draft,
  action: Action,
  previousActiveId = draft.activePropertyId,
  discoveredPartyIds?: string[],
): Draft {
  if (draft.instrumentId !== 'partition') return draft;
  let next = draft;
  let data = draft.partitionData;
  if (!data) {
    const existing = discoveredPartyIds || [
      ...new Set(
        Object.keys(draft.manual)
          .filter((key) => key.startsWith('executant|'))
          .map((key) => key.split('|')[1]),
      ),
    ];
    const clean =
      action.type === 'instrument' &&
      !draft.sources.length &&
      !Object.keys(draft.manual).some((key) => /^(?:property|executant|claimant|link)\|/.test(key));
    const ids = existing.length ? existing : ['primary'];
    if (ids.length < 2) ids.push(uid());
    const secondPart = uid();
    data = {
      familyRelationship: '',
      schedules: ids.map((id, index) => ({
        id: uid(),
        partitionerId: id,
        partIds: clean ? [index === 0 ? 'primary' : secondPart] : [],
        setDescription: partitionSetName(index),
      })),
    };
    next = {
      ...next,
      manual: {
        ...next.manual,
        ...Object.fromEntries(
          ids.map((id) => [
            `executant|${id}|executantPartyType`,
            next.manual[`executant|${id}|executantPartyType`] || 'Individual',
          ]),
        ),
      },
      propertyIds: clean ? [...next.propertyIds, secondPart] : next.propertyIds,
      activePropertyId: 'primary',
    };
  }
  if (
    action.type === 'add-party' &&
    action.role === 'executant' &&
    !data.schedules.some((schedule) => schedule.partitionerId === action.record)
  ) {
    const partId = uid();
    data = {
      ...data,
      selectedScheduleId: undefined,
      schedules: [
        ...data.schedules,
        {
          id: uid(),
          partitionerId: action.record,
          partIds: [partId],
          setDescription: partitionSetName(data.schedules.length),
        },
      ],
    };
    next = { ...next, propertyIds: [...next.propertyIds, partId], activePropertyId: partId };
  }
  if ((action.type === 'job' || action.type === 'assign') && discoveredPartyIds) {
    const added = discoveredPartyIds.filter(
      (id) => !data.schedules.some((schedule) => schedule.partitionerId === id),
    );
    for (const id of added) {
      const partId = uid();
      data = {
        ...data,
        schedules: [
          ...data.schedules,
          {
            id: uid(),
            partitionerId: id,
            partIds: [partId],
            setDescription: partitionSetName(data.schedules.length),
          },
        ],
      };
      next = { ...next, propertyIds: [...next.propertyIds, partId] };
    }
  }
  if (action.type === 'add-property') {
    const owner =
      data.schedules.find((schedule) => schedule.id === data.selectedScheduleId) ||
      data.schedules.find((schedule) => schedule.partIds.includes(previousActiveId)) ||
      data.schedules[0];
    if (owner?.allotmentType === 'cash') return { ...draft, propertyIds: draft.propertyIds.filter(id => id !== action.id), activePropertyId: previousActiveId };
    if (owner)
      data = {
        ...data,
        schedules: data.schedules.map((schedule) =>
          schedule.id === owner.id
            ? { ...schedule, partIds: [...schedule.partIds, action.id] }
            : schedule,
        ),
      };
  }
  if (action.type === 'partition-select-schedule') {
    const selected = data.schedules.find((schedule) => schedule.id === action.id);
    if (selected) {
      data = { ...data, selectedScheduleId: selected.id };
      if (selected.allotmentType === 'cash') return { ...next, partitionData: data };
      const partId = selected.partIds[0] || uid();
      if (!selected.partIds.length) {
        data = {
          ...data,
          schedules: data.schedules.map((schedule) =>
            schedule.id === selected.id ? { ...schedule, partIds: [partId] } : schedule,
          ),
        };
        next = { ...next, propertyIds: [...next.propertyIds, partId] };
      }
      next = { ...next, activePropertyId: partId };
    }
  }
  if (action.type === 'remove-record' && action.role === 'property')
    data = {
      ...data,
      removedPartIds: [...new Set([...(data.removedPartIds || []), action.record])],
      schedules: data.schedules.map((schedule) => ({
        ...schedule,
        partIds: schedule.partIds.filter((id) => id !== action.record),
      })),
    };
  if (action.type === 'remove-party' && action.role === 'executant')
    data = {
      ...data,
      schedules: data.schedules.filter((schedule) => schedule.partitionerId !== action.record),
    };
  if (action.type === 'record-order' && action.scope === 'executant')
    data = {
      ...data,
      schedules: [...data.schedules].sort(
        (a, b) => action.ids.indexOf(a.partitionerId) - action.ids.indexOf(b.partitionerId),
      ),
    };
  if (action.type === 'partition-data') data = action.value;
  if (action.type === 'active-property') data = { ...data, selectedScheduleId: data.schedules.find(schedule => schedule.partIds.includes(next.activePropertyId))?.id };
  if (action.type === 'partition-move-part')
    data = {
      ...data,
      schedules: data.schedules.map((schedule) => {
        const index = schedule.partIds.indexOf(next.activePropertyId);
        const target = index + action.direction;
        if (index < 0 || target < 0 || target >= schedule.partIds.length) return schedule;
        const ids = [...schedule.partIds];
        [ids[index], ids[target]] = [ids[target], ids[index]];
        return { ...schedule, partIds: ids };
      }),
    };
  const activePropertyId = data.schedules.some((schedule) =>
    schedule.partIds.includes(next.activePropertyId),
  )
    ? next.activePropertyId
    : data.schedules.flatMap((schedule) => schedule.partIds)[0] || next.activePropertyId;
  return { ...next, activePropertyId, partitionData: data };
}
