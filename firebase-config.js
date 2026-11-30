// Firebase REST API; pouze projekt carina-sluzby.
export const config = {
        apiKey: "AIzaSyBrjDYQD9MoRIy3QcbOLxGl6k3cNqfeiHo",
        authDomain: "carina-sluzby.firebaseapp.com",
        projectId: "carina-sluzby",
        storageBucket: "carina-sluzby.firebasestorage.app",
        messagingSenderId: "472274457728",
        appId: "1:472274457728:web:a4658b48d75b52ef8bc265"
    };
const base = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents`;
const key = encodeURIComponent(config.apiKey);
let session, pending;
const storageKey = 'carina-sluzby-auth-v1';
try { session = JSON.parse(localStorage.getItem(storageKey)); } catch {}
async function json(url, options) {
  const r = await fetch(url, options); const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || `HTTP ${r.status}`); return data;
}
async function authenticate() {
  if (session?.idToken && session.expires > Date.now()+60000) return session.idToken;
  if (!pending) pending = (async()=>{
    let d;
    if(session?.refreshToken) {
      try { const x = await json(`https://securetoken.googleapis.com/v1/token?key=${key}`, {method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:session.refreshToken})}); d={idToken:x.id_token,refreshToken:x.refresh_token,expiresIn:x.expires_in}; } catch { session=null; }
    }
    if(!d) d=await json(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
    session={idToken:d.idToken,refreshToken:d.refreshToken,expires:Date.now()+Number(d.expiresIn)*1000};
    try { localStorage.setItem(storageKey,JSON.stringify(session)); } catch {}
    return session.idToken;
  })().finally(()=>{pending=null;});
  return pending;
}
async function request(path, method='GET', body) {
  return json(base+path,{method,headers:{Authorization:'Bearer '+await authenticate(),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
}
export function decode(doc) { const out={id:doc.name.split('/').pop(),version:doc.updateTime}; for(const [k,v] of Object.entries(doc.fields||{})) out[k]=v.stringValue??v.booleanValue??v.timestampValue??v.integerValue??null; return out; }
export async function list(collection) { let rows=[],token=''; do { const d=await request(`/${collection}?pageSize=1000`+(token?'&pageToken='+encodeURIComponent(token):'')); rows.push(...(d.documents||[]).map(decode)); token=d.nextPageToken||''; }while(token); return rows; }
export async function query(collection,filters) { const parts=filters.map(([field,op,value])=>({fieldFilter:{field:{fieldPath:field},op,value:{stringValue:value}}})); const d=await request(':runQuery','POST',{structuredQuery:{from:[{collectionId:collection}],where:parts.length===1?parts[0]:{compositeFilter:{op:'AND',filters:parts}}}}); return d.filter(x=>x.document).map(x=>decode(x.document)); }
function fields(data){return Object.fromEntries(Object.entries(data).map(([k,v])=>[k,typeof v==='boolean'?{booleanValue:v}:{stringValue:String(v)}]));}
export async function add(collection,data){return decode(await request('/'+collection,'POST',{fields:fields(data)}));}
export async function patch(collection,id,data,version){ const q=new URLSearchParams(); Object.keys(data).forEach(k=>q.append('updateMask.fieldPaths',k)); if(version) q.set('currentDocument.updateTime',version); else q.set('currentDocument.exists','true'); return decode(await request(`/${collection}/${encodeURIComponent(id)}?${q}`,'PATCH',{fields:fields(data)})); }
export async function saveStaff(id,data,version){const name=`projects/${config.projectId}/databases/(default)/documents/show_staff/${id}`; await request(':commit','POST',{writes:[{update:{name,fields:fields(data)},updateMask:{fieldPaths:Object.keys(data)},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{updateTime:version}}]}); return decode(await request('/show_staff/'+encodeURIComponent(id)));}
