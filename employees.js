import {list,add,patch} from './firebase-config.js';
export let employees=[];
const $=id=>document.getElementById(id);
export const nameOf=id=>{const e=employees.find(x=>x.id===id);return e?`${e.firstName} ${e.lastName}`:id?'Neznámý pracovník':'—';};
export async function loadEmployees(){employees=(await list('employees')).filter(e=>e.firstName?.trim()&&e.lastName?.trim()).sort((a,b)=>a.lastName.localeCompare(b.lastName,'cs')||a.firstName.localeCompare(b.firstName,'cs'));return employees;}
let busy=false;
export function initEmployees(onChange){
 const status=$('employeeStatus');
 async function run(fn){if(busy)return;busy=true;try{await fn();await loadEmployees();render();onChange();status.textContent='Hotovo.';}catch(e){status.textContent='Chyba: '+e.message;}finally{busy=false;}}
 function render(){const root=$('employeeList');root.replaceChildren();for(const e of employees){const row=document.createElement('div');row.className='employee-row';const text=document.createElement('span');text.textContent=`${e.lastName} ${e.firstName}${e.active?'':' (neaktivní)'}`;row.append(text);for(const [label,fn] of [['Upravit',async()=>{const firstName=prompt('Jméno',e.firstName)?.trim();if(!firstName)return;const lastName=prompt('Příjmení',e.lastName)?.trim();if(!lastName)return;await patch('employees',e.id,{firstName,lastName},e.version); }],[e.active?'Deaktivovat':'Aktivovat',()=>patch('employees',e.id,{active:!e.active},e.version)]]){const b=document.createElement('button');b.className='stats-action-btn';b.textContent=label;b.onclick=()=>run(fn);row.append(b);}root.append(row);}}
 $('employeeForm').onsubmit=ev=>{ev.preventDefault();run(async()=>{const firstName=$('firstName').value.trim(),lastName=$('lastName').value.trim();if(!firstName||!lastName)throw Error('Vyplň obě jména.');if(employees.some(e=>(e.firstName+' '+e.lastName).toLocaleLowerCase('cs')===(firstName+' '+lastName).toLocaleLowerCase('cs')))throw Error('Pracovník již existuje.');await add('employees',{firstName,lastName,active:true});ev.target.reset();});};
 $('employeesBtn').onclick=()=>{ $('optionsPanel').hidden=true;$('employeesPanel').hidden=false;run(async()=>{});};
 $('employeesClose').onclick=()=>{$('employeesPanel').hidden=true;$('optionsPanel').hidden=false;};
}
