/* Shared helpers for the card link-preview functions. */

const API_URL=process.env.APPS_SCRIPT_URL||
  "https://script.google.com/macros/s/AKfycbxypiPlx03NxLC1riLifBALvIWLkrSSnMlkKjUXa5CajVzxVBlpxX0J0d9xGdWBMBAFWw/exec";

const GUID_RE=/^[0-9a-fA-F-]{20,64}$/;

function originOf(req){
  const host=String(req.headers["x-forwarded-host"]||req.headers.host||"").split(",")[0].trim();
  let proto=String(req.headers["x-forwarded-proto"]||"").split(",")[0].trim();

  if(!proto)proto=/^(localhost|127\.)/.test(host)?"http":"https";

  return proto+"://"+host;
}

function guidOf(req){
  let g=req.query&&req.query.guid;

  if(Array.isArray(g))g=g[0];
  g=String(g||"").trim();

  return GUID_RE.test(g)?g:"";
}

/* The card record from Apps Script (null when missing, inactive or slow). */
async function fetchCard(guid,ms){
  try{
    const ctl=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),ms||6000);
    const res=await fetch(API_URL+"?action=card&guid="+encodeURIComponent(guid),{signal:ctl.signal,redirect:"follow"});
    clearTimeout(timer);

    const data=await res.json();

    if(!(data&&data.success&&data.record))return null;

    /* grace period: the card is shown in the plain white design, so the link picture is too */
    if(data.blank)data.record._blank=true;

    return data.record;
  }catch(e){
    return null;
  }
}

function esc(s){
  return String(s==null?"":s)
    .replace(/&/g,"&amp;")
    .replace(/"/g,"&quot;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;");
}

module.exports={API_URL,originOf,guidOf,fetchCard,esc};
