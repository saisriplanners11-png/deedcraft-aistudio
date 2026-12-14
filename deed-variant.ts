import { definitionFor, type InstrumentId } from './instruments';

/** Resolve current dashboard labels and historical labels to the saved variant ID. */
export function deedVariantId(instrument: InstrumentId, label: string): string | undefined {
  const historicalId = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return definitionFor(instrument).variants.find(variant => variant.label === label || variant.id === historicalId)?.id;
}
