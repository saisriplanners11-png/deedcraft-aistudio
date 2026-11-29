import { ALL_FIELDS } from './fields';
import type { StructuredBinding, StructuredScope } from './structured-template';
const normalize = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** Aliases describe saved fields, not formatted values or derived record associations. */
export function structuredSavedFieldCatalog(): { bindings: Record<string, StructuredBinding>; conflicts: string[] } {
 const grouped = new Map<string, { token: string; bindings: StructuredBinding[] }>();
 for (const field of ALL_FIELDS) {
  if (!field.ph) continue;
  const scope: StructuredScope = field.id.startsWith('executant') ? 'executant' : field.id.startsWith('claimant') ? 'claimant' : ['executionDate','consid','stampValue'].includes(field.id) ? 'transaction' : 'property';
  for (const token of Array.isArray(field.ph) ? field.ph : [field.ph]) {
   const key=normalize(token),group=grouped.get(key)||{token,bindings:[]};
   if (!group.bindings.some(b=>b.key===field.id&&b.scope===scope))group.bindings.push({scope,key:field.id});grouped.set(key,group);
  }
 }
 const bindings: Record<string,StructuredBinding>=Object.create(null),conflicts:string[]=[];
 for(const group of grouped.values())if(group.bindings.length===1)bindings[group.token]=group.bindings[0];else conflicts.push(group.token);
 return {bindings,conflicts};
}
export function structuredSavedFieldAliases(): Record<string, StructuredBinding> { return structuredSavedFieldCatalog().bindings; }
