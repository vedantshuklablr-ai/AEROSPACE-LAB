// Optional bridge connection. No network call is made until connect() is called.
(function(root){
  "use strict";
  const routes={cpp:"/api/physics/step",java:"/api/atc/state",python:"/api/analytics/report"};
  function createAdapter(options={}){
    const fetchImpl=options.fetchImpl||root.fetch;
    const onStatus=typeof options.onStatus==="function"?options.onStatus:()=>{};
    let connected=false,base="",kind="cpp",controller=null;
    const status=()=>({connected,kind,base});
    function publish(message){onStatus({connected,kind,base,message})}
    async function connect(config={}){
      kind=routes[config.kind]?config.kind:"cpp";
      let url;
      try{url=new URL(String(config.url||""))}catch(_){publish("Invalid local bridge URL");return false}
      if(!["http:","https:"].includes(url.protocol)||!url.hostname){publish("Use an HTTP bridge URL");return false}
      const host=url.hostname.toLowerCase().replace(/^\[|\]$/g,"");
      if(!["localhost","127.0.0.1","::1"].includes(host)){publish("Bridge must run on this computer");return false}
      base=url.toString().replace(/\/+$/,"" );connected=false;publish("Checking local bridge");
      if(typeof fetchImpl!=="function"){publish("Fetch is unavailable; local engine remains active");return false}
      controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),1800);
      try{
        const response=await fetchImpl(base+"/health",{method:"GET",headers:{Accept:"application/json"},signal:controller.signal});
        if(!response||!response.ok)throw new Error("Bridge health check failed");
        connected=true;publish("Bridge connected");return true;
      }catch(_){connected=false;publish("Bridge unavailable; local engine remains active");return false}
      finally{clearTimeout(timeout);controller=null}
    }
    function disconnect(){if(controller)controller.abort();controller=null;connected=false;publish("Local engine active")}
    async function request(payload){
      if(!connected||typeof fetchImpl!=="function")return {ok:false,local:true};
      const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),2500);
      try{
        const response=await fetchImpl(base+routes[kind],{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(payload),signal:abort.signal});
        if(!response||!response.ok)throw new Error("Bridge request failed");
        return {ok:true,local:false,data:await response.json()};
      }catch(_){connected=false;publish("Bridge lost; local engine resumed");return {ok:false,local:true}}
      finally{clearTimeout(timeout)}
    }
    publish("Local engine active");
    return {connect,disconnect,request,status};
  }
  root.AeroBackend={createAdapter};
})(globalThis);

