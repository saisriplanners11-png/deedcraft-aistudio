import activation from './structured-template-activation.json';
import catalog from './structured-template-catalog.json';

export function structuredDefaultVersion(previousId:string):string {
  return activation.enabled?(previousId==='sale-deed-v12'||previousId==='sale-deed-v13'?'sale-deed-v14':catalog.find(item=>item.previousId===previousId)?.id||previousId):previousId;
}
export const structuredTemplatesEnabled=()=>activation.enabled;
