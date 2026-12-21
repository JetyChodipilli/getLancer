'use client';
import './account-menu.css';
import {ChevronDown,Check,LogOut,UserRound,LayoutDashboard,FlaskConical,Settings} from 'lucide-react';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuLabel,DropdownMenuItem,DropdownMenuSeparator,DropdownMenuSub,DropdownMenuSubTrigger,DropdownMenuSubContent} from '@/components/ui/dropdown-menu';
import ProfileAvatar from './profile-avatar';
import {tabMediaUrl} from '@/lib/private-media';

type Account={id:string;name:string;role:string};
export default function AccountMenu({name,role,email,avatarUrl,demoAccounts,selectedId,onSwitch,onWorkspace,onProfile,onSettings,onExit,exitPending=false}:{name:string;role:string;email?:string;avatarUrl?:string;demoAccounts?:Account[];selectedId?:string;onSwitch?:(id:string)=>void;onWorkspace:()=>void;onProfile?:()=>void;onSettings?:()=>void;onExit:()=>void;exitPending?:boolean}){
 const displayName=(name.includes('@')?name.split('@')[0]:name).trim()||'Member';
 const picture=tabMediaUrl(avatarUrl);
 return <DropdownMenu><DropdownMenuTrigger asChild><button className="account-trigger account-trigger-centered" aria-label={`Account menu for ${name}`}><ProfileAvatar className="account-avatar" name={displayName} src={picture}/><span className="account-identity"><strong>{displayName.split(/\s+/)[0]}</strong>{demoAccounts&&<small>Demo</small>}</span><ChevronDown size={16} aria-hidden="true"/></button></DropdownMenuTrigger><DropdownMenuContent className="account-popover account-menu-centered" align="end" sideOffset={12}>
  <DropdownMenuLabel className="account-menu-heading"><ProfileAvatar className="account-avatar account-avatar-profile" name={displayName} src={picture}/><div className="account-menu-person"><strong>{displayName}</strong>{(demoAccounts||email)&&<span>{demoAccounts?'Sample account · no real sign-in':email}</span>}<small className="account-role">{role}</small></div></DropdownMenuLabel>
  {onProfile&&<DropdownMenuItem className="account-profile-action" onSelect={onProfile}><UserRound/>Edit profile</DropdownMenuItem>}
  <DropdownMenuItem onSelect={onWorkspace}><LayoutDashboard/>My workspace</DropdownMenuItem>
  {onSettings&&<DropdownMenuItem onSelect={onSettings}><Settings/>Account settings</DropdownMenuItem>}
  {demoAccounts&&<><DropdownMenuSeparator/><DropdownMenuLabel className="account-switch-label">Demo tools</DropdownMenuLabel><DropdownMenuSub><DropdownMenuSubTrigger><FlaskConical/>Switch demo account</DropdownMenuSubTrigger><DropdownMenuSubContent className="account-switch-popover">{demoAccounts.map(account=><DropdownMenuItem key={account.id} onSelect={()=>onSwitch?.(account.id)}><span className="account-avatar account-avatar-small" aria-hidden="true">{account.name.split(' ').map(w=>w[0]).join('')}</span><span className="account-choice"><strong>{account.name}</strong><small>{account.role}</small></span>{account.id===selectedId&&<Check size={16} className="account-check"/>}</DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub></>}
  <DropdownMenuSeparator/><DropdownMenuItem disabled={exitPending} onSelect={onExit}><LogOut/>{exitPending?'Signing out…':demoAccounts?'Exit demo':'Log out'}</DropdownMenuItem>
 </DropdownMenuContent></DropdownMenu>;
}
