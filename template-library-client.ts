import { loadTemplate } from './template';
import { TEMPLATE_VERSIONS } from './legal-registry';
import type { LibraryListing, LibraryRevision, TemplatePin } from './template-library-types';
import { canonicalContract } from './template-fields';
import { libraryFamilyFor, TEMPLATE_FAMILIES } from './template-library-families';
import { DEED_PRESERVATION_VERSION } from './deed-preservation';
import structuredActivation from './structured-template-activation.json';

export async function templateRequest<T>(path = '', init?: RequestInit): Promise<T> {
  const headers=new Headers(init?.headers);
  headers.set('X-Deedcraft-Renderer',structuredActivation.releaseId);
  const response = await fetch('/api/templates' + path, { ...init, headers, credentials: 'same-origin', cache: 'no-store', signal: init?.signal || AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Template request failed.');
  return data;
}
export const listTemplates = () => templateRequest<LibraryListing>();
export function requireCurrentDeedRules(listing: Pick<LibraryListing, 'preservationVersion'>): void {
  if (listing.preservationVersion !== DEED_PRESERVATION_VERSION) {
    throw new Error(`This computer has deed rules ${DEED_PRESERVATION_VERSION}, while the shared dashboard has ${listing.preservationVersion || 'an unknown version'}. Reload this page to get the current rules before generating a deed.`);
  }
}
export function bundledTemplatePin(versionId: string = TEMPLATE_FAMILIES.sale.defaultId): TemplatePin {
  const version = TEMPLATE_VERSIONS.find(item => item.id === versionId) || TEMPLATE_VERSIONS.find(item => item.id === TEMPLATE_FAMILIES.sale.defaultId)!;
  return { versionId: version.id, hash: version.sha256!, name: version.id.startsWith('general-poa-') ? `General Power of Attorney v${version.version.split('.')[0]}` : version.instrumentId === 'agreement_of_sale' ? `Agreement of Sale Cum GPA v${version.version.split('.')[0]}` : version.id.startsWith('gift-municipal-') ? `Municipal Gift v${version.version.split('.')[0]}` : `Built-in ${version.instrumentId === 'partition' ? 'Partition' : version.instrumentId === 'release' ? 'Release' : version.instrumentId === 'reconveyance' ? 'Reconveyance' : version.instrumentId === 'gift' ? 'Gift' : 'Sale'} v${version.version.split('.')[0]}`, saleOpenings: ['sale-deed-v7', 'sale-deed-v9', 'sale-deed-v10', 'sale-deed-v11', 'sale-deed-v12', 'sale-deed-v13', 'sale-deed-v14', 'sale-deed-v15','sale-deed-v16','sale-deed-v17'].includes(version.id) };
}
export const pinFor = (version: LibraryRevision): TemplatePin => ({ saleOpenings: version.saleOpenings ?? version.validation?.saleOpenings, versionId: version.id, hash: version.hash, name: version.filename, family: libraryFamilyFor(version.instrumentId, version.variantId), fieldContract: version.fieldContract, schemaHash: version.schemaHash, packageHash: version.packageHash, contractVersion: version.contractVersion });

const cache = new Map<string, Promise<Uint8Array>>();
export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function verifyTemplateBytes(bytes: Uint8Array, expectedHash: string): Promise<Uint8Array> {
  const actual = await sha256(bytes);
  if (actual !== expectedHash) throw new Error('Template integrity check failed. Retry downloading this version.');
  return bytes;
}
export async function loadLibraryBytes(pin: TemplatePin): Promise<Uint8Array> {
  if (pin.schemaHash) await verifyTemplateBytes(new TextEncoder().encode(canonicalContract(pin.fieldContract)), pin.schemaHash);
  if (pin.packageHash && pin.schemaHash && pin.contractVersion) await verifyTemplateBytes(new TextEncoder().encode(pin.hash + ':' + pin.schemaHash + ':' + pin.contractVersion), pin.packageHash);
  if (pin.bytes) return verifyTemplateBytes(pin.bytes, pin.hash);
  if (TEMPLATE_VERSIONS.some(version => version.id === pin.versionId && version.sha256 === pin.hash)) return verifyTemplateBytes(await loadTemplate(pin.versionId), pin.hash);
  const key = pin.versionId + ':' + pin.hash + ':' + (pin.packageHash || 'legacy');
  let pending = cache.get(key);
  if (!pending) {
    pending = (async () => {
      const response = await fetch(`/api/templates/versions/${encodeURIComponent(pin.versionId)}/download`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error('The selected template version could not be downloaded. Retry when the library is available.');
      return verifyTemplateBytes(new Uint8Array(await response.arrayBuffer()), pin.hash);
    })().catch(error => { cache.delete(key); throw error; });
    cache.set(key, pending);
  }
  return pending;
}
