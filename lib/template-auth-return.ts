const storageKey='getlancer.template-auth-return';

export function templateAuthReturn(value:unknown){
 return typeof value==='string'&&/^\/templates\/[a-z0-9][a-z0-9-]{0,139}$/.test(value)?value:undefined;
}

export function saveTemplateAuthReturn(path?:string){
 try{
  const destination=templateAuthReturn(path);
  if(destination)sessionStorage.setItem(storageKey,JSON.stringify({path:destination,created:Date.now()}));
  else sessionStorage.removeItem(storageKey);
 }catch{/* Sign in remains available without session storage. */}
}

export function takeTemplateAuthReturn(){
 try{
  const stored=sessionStorage.getItem(storageKey);
  if(!stored)return undefined;
  sessionStorage.removeItem(storageKey);
  const {path,created}=JSON.parse(stored);
  if(typeof created==='number'&&created<=Date.now()&&Date.now()-created<15*60*1000)return templateAuthReturn(path);
 }catch{/* Ignore invalid or unavailable storage. */}
 return undefined;
}
