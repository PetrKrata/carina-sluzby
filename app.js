import {query,saveStaff} from './firebase-config.js';
import {employees,loadEmployees,initEmployees,nameOf} from './employees.js';
import {initStats} from './statistiky.js';
const $=id=>document.getElementById(id);
const EDIT_PIN='1234', DATE_PIN='1234'; // Vývojové PINy, nikoli zabezpečení databáze.
const iso=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const earliest=()=>{const d=new Date();d.setDate(d.getDate()-29);return iso(d);};
let date=iso(),shows=[],unlocked=false,busy=false,ready=false;
const select=$('showSelect'),p=$('presenterSelect'),r=$('directorSelect'),save=$('saveBtn'),edit=$('editBtn');
const current=()=>shows.find(s=>s.id===select.value);
const complete=s=>Boolean(s?.presenterId&&s?.directorId);
function status(text,type='info'){$('status').textContent=text;$('status').className='status '+type;}
function fill(el,id){el.replaceChildren(new Option('Vyberte kolegu',''));for(const e of employees.filter(e=>e.active||e.id===id))el.add(new Option(`${e.firstName} ${e.lastName}${e.active?'':' (neaktivní)'}`,e.id));if(id&&!employees.some(e=>e.id===id))el.add(new Option('Neznámý pracovník',id));el.value=id||'';}
function controls(){const s=current(),locked=complete(s)&&!unlocked;select.disabled=busy||!ready||!shows.length;p.disabled=r.disabled=busy||!ready||!s||locked;save.hidden=locked;save.disabled=busy||!ready||!s||locked||!p.value||!r.value;edit.hidden=!locked;edit.disabled=busy||!ready;for(const id of ['refreshBtn','changeDateBtn','optionsBtn'])$(id).disabled=busy;}
function render(){unlocked=false;const s=current();fill(p,s?.presenterId);fill(r,s?.directorId);$('showMeta').textContent=s?(s.typ==='modry'?'Školní':s.typ==='hnedy'?'Veřejnost':s.type||''):'';status(s?(complete(s)?'✓ Uloženo':`Načteno pořadů: ${shows.length}`):'Pro vybraný den nejsou aktivní pořady.',complete(s)?'ok':'info');controls();}
async function load(){if(busy)return;busy=true;ready=false;controls();$('dateLabel').textContent=new Date(date+'T12:00:00').toLocaleDateString('cs-CZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'});status('Načítám pořady…');const old=select.value;try{const [rows]=await Promise.all([query('show_staff',[['datumISO','EQUAL',date]]),loadEmployees()]);shows=rows.filter(s=>s.aktivni===true&&s.nazev&&s.cas).sort((a,b)=>a.cas.localeCompare(b.cas));select.replaceChildren();for(const s of shows)select.add(new Option(`${s.cas} – ${s.nazev}`,s.id));if(!shows.length)select.add(new Option('Žádné pořady',''));else if(shows.some(s=>s.id===old))select.value=old;else{const n=new Date(),minutes=n.getHours()*60+n.getMinutes(),dist=s=>{const [h,m]=s.cas.split(':').map(Number);return Math.abs(h*60+m-minutes);};select.value=shows.reduce((a,b)=>dist(b)<dist(a)?b:a).id;}ready=true;render();}catch(e){shows=[];select.replaceChildren();status('Načtení selhalo: '+e.message,'error');}finally{busy=false;controls();}}
select.onchange=render;p.onchange=r.onchange=controls;
edit.onclick=()=>{if(prompt('Zadej PIN pro editaci:')!==EDIT_PIN){status('Editace neodemčena.','error');return;}unlocked=true;status('Editace odemčena.');controls();};
save.onclick=async()=>{const s=current();if(busy||!ready||!s||!p.value||!r.value||(complete(s)&&!unlocked))return;const data={presenterId:p.value,directorId:r.value};if(!employees.some(e=>e.id===data.presenterId&&e.active)&&data.presenterId!==s.presenterId||!employees.some(e=>e.id===data.directorId&&e.active)&&data.directorId!==s.directorId){status('Vyber aktivní pracovníky.','error');return;}busy=true;controls();status('Ukládám…');try{const saved=await saveStaff(s.id,data,s.version);if(saved.presenterId!==data.presenterId||saved.directorId!==data.directorId)throw Error('Kontrola zápisu nesouhlasí.');Object.assign(s,saved);render();status('✓ Uloženo','ok');}catch(e){status('Uložení se nepodařilo: '+e.message+' — obnov pořady před dalším pokusem.','error');ready=false;}finally{busy=false;controls();}};
$('refreshBtn').onclick=load;
$('changeDateBtn').onclick=()=>{if(prompt('Zadej PIN pro výběr jiného data:')!==DATE_PIN){status('Výběr data neodemčen.','error');return;}$('datePickerInput').min=earliest();$('datePickerInput').max=iso();$('datePickerInput').value=date;$('datePickerPanel').hidden=false;};
$('datePickerCloseBtn').onclick=()=>{$('datePickerPanel').hidden=true;};
$('datePickerApplyBtn').onclick=()=>{const v=$('datePickerInput').value;if(!v||v<earliest()||v>iso()){alert('Vyber povolené datum.');return;}date=v;$('datePickerPanel').hidden=true;load();};
$('optionsBtn').onclick=()=>{$('optionsPanel').hidden=false;};$('optionsClose').onclick=()=>{$('optionsPanel').hidden=true;};
initEmployees(()=>{const a=p.value,b=r.value;fill(p,a);fill(r,b);controls();});initStats();load();
