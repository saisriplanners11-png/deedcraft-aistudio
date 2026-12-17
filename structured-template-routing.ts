import activation from './structured-template-activation.json';
import catalog from './structured-template-catalog.json';

export function structuredDefaultVersion(previousId:string):string {
  return activation.enabled?(['sale-deed-v12','sale-deed-v13','sale-deed-v14','sale-deed-v15','sale-deed-v16'].includes(previousId)?'sale-deed-v17':catalog.find(item=>item.previousId===previousId)?.id||previousId):previousId;
}
export const structuredTemplatesEnabled=()=>activation.enabled;
