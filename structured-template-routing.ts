import activation from './structured-template-activation.json';
import catalog from './structured-template-catalog.json';

export function structuredDefaultVersion(previousId:string):string {
  return activation.enabled?catalog.find(item=>item.previousId===previousId)?.id||previousId:previousId;
}
export const structuredTemplatesEnabled=()=>activation.enabled;
