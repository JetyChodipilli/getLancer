import {AuthForm} from '../../components/auth-form';
import {backendOrigin} from '@/lib/server';
import {templateAuthReturn} from '@/lib/template-auth-return';
export default async function Page({searchParams}:{searchParams:Promise<{reset?:string|string[];next?:string|string[]}>}){
 const [params,origin]=await Promise.all([searchParams,backendOrigin()]);
 return <AuthForm preview={!origin} reset={params.reset==='1'} returnTo={templateAuthReturn(params.next)}/>;
}
