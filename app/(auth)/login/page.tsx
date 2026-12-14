import {AuthForm} from '../../components/auth-form';
import {backendOrigin} from '@/lib/server';
import {templateAuthReturn} from '@/lib/template-auth-return';
export default async function Page({searchParams}:{searchParams:Promise<{reset?:string|string[];next?:string|string[]}>}){
 const [params,origin]=await Promise.all([searchParams,backendOrigin()]);
 const returnTo=params.next==='/workspace?tab=account'||params.next==='/workspace?tab=profile'
  ? params.next : templateAuthReturn(params.next);
 return <AuthForm preview={!origin} reset={params.reset==='1'} returnTo={returnTo}/>;
}
