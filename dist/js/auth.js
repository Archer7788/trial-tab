"use strict";
const TrailAuth=(()=>{
  let client;

  async function connect(config) {
    await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="/vendor/supabase.js";
      script.onload=resolve;
      script.onerror=()=>reject(new Error("Google sign-in could not load. Refresh to try again."));
      document.head.append(script);
    });
    client=window.supabase.createClient(config.url,config.publishableKey,{
      auth:{flowType:"pkce",detectSessionInUrl:false},
    });

    const url=new URL(location.href);
    const code=url.searchParams.get("code");
    const hash=new URLSearchParams(url.hash.slice(1));
    let failed=url.searchParams.has("error") || hash.has("error");
    if(code || failed) {
      for(const param of ["code","error","error_code","error_description"]) url.searchParams.delete(param);
      if(hash.has("error")) url.hash="";
      history.replaceState(null,"",url);
      if(code && !failed) {
        const {error}=await client.auth.exchangeCodeForSession(code);
        failed=Boolean(error);
      }
    }

    const {data}=await client.auth.getSession();
    const userId=data.session?.user.id;
    client.auth.onAuthStateChange((event,session)=>{
      if(event!=="INITIAL_SESSION" && session?.user.id!==userId) location.reload();
    });
    window.addEventListener("pageshow",event=>{if(event.persisted) location.reload();});
    return {signedIn:Boolean(userId),failed};
  }

  async function accessToken() {
    if(!client) return null;
    const {data}=await client.auth.getSession();
    return data.session?.access_token;
  }

  async function signIn() {
    const {error}=await client.auth.signInWithOAuth({
      provider:"google",
      options:{redirectTo:new URL("/",location.origin).href,queryParams:{prompt:"select_account"}},
    });
    if(error) throw new Error("Google sign-in could not start. Try again.");
  }

  async function signOut() {
    const {error}=await client.auth.signOut({scope:"local"});
    if(error) throw new Error("Sign-out could not finish. Try again.");
    location.reload();
  }

  return {connect,accessToken,signIn,signOut};
})();
