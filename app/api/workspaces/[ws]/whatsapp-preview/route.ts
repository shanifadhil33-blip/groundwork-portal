import { endpoint } from '../../../../../lib/api';
import { whatsappPreview } from '../../../../../lib/services/whatsapp-preview';
export const POST=endpoint(({user,params,body})=>whatsappPreview(user,params.ws,body),{body:true});
