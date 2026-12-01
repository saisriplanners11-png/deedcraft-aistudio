import { readZip, replaceRunText, writeZip } from './docx';

const aadhaarNumber = /\b(Aadhaa?r(?:\s*(?:Card|Number|No)\b\.?)?(?:\s*\(if any\))?\s*[:–-]?\s*)(\d(?:[\s-]*\d){11})(?![\s-]*\d)/gi;

export function maskDeedAadhaarXml(xml: string): string {
  return xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, paragraph =>
    replaceRunText(paragraph, aadhaarNumber, match => match[1] + 'xxxx xxxx ' + match[2].replace(/\D/g, '').slice(-4)));
}

/** Mask labelled Aadhaar numbers in the downloadable copy, including split Word runs. */
export async function maskDeedAadhaar(blob: Blob): Promise<Blob> {
  const entries = await readZip(new Uint8Array(await blob.arrayBuffer()));
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let changed = false;
  for (const entry of entries) {
    if (!/^word\/[^/]+\.xml$/.test(entry.name)) continue;
    const xml = decoder.decode(entry.data);
    const masked = maskDeedAadhaarXml(xml);
    if (masked === xml) continue;
    entry.data = encoder.encode(masked);
    changed = true;
  }
  return changed ? new Blob([new Uint8Array(await writeZip(entries))], { type: blob.type }) : blob;
}
