// No free text, vitals input, provider credentials, or private API calls in public mode.
async function send(path,body,token,signal){
  const response=await fetch('/api/demo/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal,cache:'no-store'});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'Hosted workspace unavailable');
  return data;
}
export const startWorkspace=signal=>send('session',{},null,signal);
export const runCommand=(token,command)=>send('command',command,token);
