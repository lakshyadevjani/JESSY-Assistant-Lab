let accessToken='';
export const setAccessToken=value=>{accessToken=value};
const base=import.meta.env.VITE_JESSY_API_URL || 'http://127.0.0.1:5000';
export async function apiFetch(path,options={}){
 if(!path.startsWith('/')||path.startsWith('//'))throw new Error('Invalid API path');
 const headers=new Headers(options.headers);
 headers.set('Authorization','Bearer '+accessToken);
 const response=await fetch(base+path,{...options,headers,credentials:'omit',cache:'no-store',redirect:'error',signal:options.signal||AbortSignal.timeout(70000)});
 if(!response.ok){
  let error='Request rejected ('+response.status+')';
  try{const data=await response.json();if(typeof data.error==='string')error=data.error;}catch{/* generic failure */}
  throw new Error(error);
 }
 return response;
}
export const post=(path,body)=>apiFetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(res=>res.json());
