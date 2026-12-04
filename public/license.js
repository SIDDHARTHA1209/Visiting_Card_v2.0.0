/*
  Licence / subscription UI  (license.js)

  Include AFTER common.js with  data-lic="full" | "soft" | "quiet":
    full  - owner pages (home, create, success): reminder banner + renewal screen
    soft  - saved page: banner only (saved contacts always stay readable)
    quiet - card page: no banner, no screen. Viewers are never asked to pay.
            It only exposes DVCL.ownerOk() so Edit can be hidden.

  The checks here are only for a friendly experience. The real enforcement
  is on the server (Code.gs / License.gs).
*/
(function(){
  "use strict";

  var tag=document.currentScript;
  var MODE=(tag&&tag.getAttribute("data-lic"))||"full";
  var KEY="dvcLic";
  var DAY=86400000;
  var data=null;
  var chosenPlan="";
  var shownMethod=null;
  var pollTimer=0;
  var overlay=null;
  var overlayState="";
  var banner=null;

  function $(s,r){return (r||document).querySelector(s);}
  function esc(s){
    return String(s==null?"":s).replace(/[&<>"']/g,function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function rupees(n){return "₹"+Number(n).toLocaleString("en-IN");}
  function readCache(){
    try{return JSON.parse(localStorage.getItem(KEY)||"null");}catch(e){return null;}
  }
  function writeCache(d){
    try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}
  }

  /* state worked out on the device from the dates, so it also works offline */
  function stateOf(d){
    if(!d||!d.license)return"unknown";
    var l=d.license;
    if(l.state==="blocked")return"blocked";
    var exp=Date.parse(l.expiresAt),g=Date.parse(l.graceEndsAt),now=Date.now();
    if(!exp)return l.state;
    if(now<=exp)return l.paid?"active":"trial";
    if(now<=g)return"grace";
    return"expired";
  }
  function daysLeft(d){
    return Math.ceil((Date.parse(d.license.expiresAt)-Date.now())/DAY);
  }
  function graceLeft(d){
    return Math.max(0,Math.ceil((Date.parse(d.license.graceEndsAt)-Date.now())/DAY));
  }
  function isOk(){
    var s=stateOf(data);
    return s==="unknown"||s==="trial"||s==="active";
  }

  /* ---------- styles ---------- */
  function addStyles(){
    if($("#dvclStyle"))return;
    var st=document.createElement("style");
    st.id="dvclStyle";
    st.textContent=
".dvcl-banner{position:sticky;top:0;z-index:9000;display:flex;align-items:center;gap:10px;padding:10px 14px;background:#1b2a2a;color:#c9f3e6;border-bottom:1px solid rgba(45,212,167,.3);font:600 13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}"+
".dvcl-banner span{flex:1}"+
".dvcl-banner button{border:0;border-radius:999px;padding:7px 14px;background:#0f7a6e;color:#fff;font:700 12px system-ui,sans-serif;cursor:pointer}"+
".dvcl-banner .x{background:transparent;color:#8fd9c0;padding:4px 8px;font-size:16px}"+
".select-row{display:flex;align-items:center;justify-content:space-between;gap:10px}"+
".sub-chip{display:inline-flex;align-items:center;gap:7px;border:0;border-radius:999px;padding:5px 11px;font:700 12px system-ui,-apple-system,Segoe UI,sans-serif;cursor:pointer;background:rgba(45,212,167,.13);color:#47e0b5;white-space:nowrap}"+
".sub-chip.hidden{display:none}"+
".sub-chip i{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}"+
".sub-chip.amb{background:rgba(255,194,74,.15);color:#ffc24a}"+
".sub-chip.red{background:rgba(255,107,129,.15);color:#ff7d92}"+
".dvcl-ov{position:fixed;inset:0;z-index:9500;background:rgba(8,10,16,.66);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);display:flex;align-items:flex-end;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}"+
"@media(min-width:620px){.dvcl-ov{align-items:center}}"+
".dvcl-sheet{width:100%;max-width:460px;max-height:94vh;overflow:auto;background:#171a22;color:#eef1ff;border-radius:22px 22px 0 0;border-top:1px solid #2a2e38;padding:10px 16px 22px;box-shadow:0 -10px 40px rgba(0,0,0,.45)}"+
"@media(min-width:620px){.dvcl-sheet{border-radius:22px;border:1px solid #2a2e38}}"+
".dvcl-grab{width:38px;height:4px;border-radius:4px;background:#3a3e4a;margin:0 auto 14px}"+
".dvcl-sheet h2{margin:0;font-size:20px;line-height:1.2}"+
".dvcl-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}"+
".dvcl-pill{border-radius:999px;padding:4px 11px;font-size:12px;font-weight:800;background:rgba(45,212,167,.15);color:#47e0b5;white-space:nowrap}"+
".dvcl-pill.amb{background:rgba(255,194,74,.15);color:#ffc24a}"+
".dvcl-pill.red{background:rgba(255,107,129,.15);color:#ff7d92}"+
".dvcl-sheet p{margin:0 0 12px;color:#9aa6d1;font-size:14px;line-height:1.5}"+
".dvcl-big{background:#1e222c;border-radius:16px;padding:14px;margin:0 0 4px}"+
".dvcl-big .n{font-size:32px;font-weight:800;letter-spacing:-.02em;line-height:1.1}"+
".dvcl-big .n small{font-size:14px;color:#9aa6d1;font-weight:600}"+
".dvcl-big .p{color:#9aa6d1;font-size:13px;margin-top:3px}"+
".dvcl-bar{height:8px;border-radius:8px;background:#2c3140;margin:12px 0 8px;overflow:hidden}"+
".dvcl-bar i{display:block;height:100%;background:linear-gradient(90deg,#0f7a6e,#2dd4a7);border-radius:8px}"+
".dvcl-mt{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;color:#9aa6d1}.dvcl-mt b{color:#eef1ff}"+
".dvcl-note{font-size:13px;color:#8fd9c0;margin:12px 2px 6px;line-height:1.45}"+
".dvcl-info{background:#232838;color:#c9d3f5;border-radius:12px;padding:10px 12px;font-size:13px;margin:10px 0 0;line-height:1.45}"+
".dvcl-pend{background:#3a2f12;color:#ffd98a;border-radius:12px;padding:10px 12px;font-size:13px;margin:10px 0 0;line-height:1.45}"+
".dvcl-lnk{display:flex;justify-content:space-between;align-items:center;width:100%;padding:14px 4px;border:0;border-bottom:1px solid #262a35;background:transparent;color:#eef1ff;font:inherit;font-size:14px;text-align:left;text-decoration:none;cursor:pointer}"+
".dvcl-lnk span{color:#7c869f}"+
".dvcl-hist{padding:4px 4px 8px;border-bottom:1px solid #262a35}"+
".dvcl-hr{display:flex;justify-content:space-between;gap:10px;padding:8px 0;font-size:13px}.dvcl-hr s{text-decoration:none;display:block;color:#7c869f;font-size:11.5px}"+
".dvcl-tag{font-size:11px;font-weight:800;border-radius:99px;padding:2px 8px;height:fit-content;background:rgba(45,212,167,.15);color:#47e0b5}.dvcl-tag.y{background:rgba(255,194,74,.16);color:#ffc24a}.dvcl-tag.r{background:rgba(255,107,129,.16);color:#ff7d92}"+
".dvcl-safe{display:flex;gap:10px;align-items:flex-start;background:rgba(45,212,167,.1);color:#8fd9c0;border-radius:14px;padding:11px 13px;font-size:13.5px;line-height:1.45;margin:12px 0}"+
".dvcl-plans{display:grid;gap:10px;margin:0 0 14px}"+
".dvcl-plan{position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px;border:2px solid #2c3140;border-radius:16px;padding:13px 14px;background:#1e222c;color:inherit;text-align:left;cursor:pointer;font:inherit}"+
".dvcl-plan.on{border-color:#2dd4a7;background:#1a2b2b}"+
".dvcl-plan b{display:block;font-size:15px}"+
".dvcl-plan small{color:#9aa6d1;font-size:12.5px}"+
".dvcl-plan .pr{font-size:20px;font-weight:800;text-align:right}"+
".dvcl-badge{position:absolute;top:-10px;right:12px;background:#0f7a6e;color:#fff;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:700}"+
".dvcl-btn{display:block;width:100%;border:0;border-radius:14px;padding:14px;background:#0f7a6e;color:#fff;font:700 15px system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer;margin:12px 0 0}"+
".dvcl-btn.alt{background:#262b38;color:#eef1ff}"+
".dvcl-btn[disabled]{opacity:.6;cursor:default}"+
".dvcl-pay{border:1px solid #2c3140;border-radius:16px;padding:14px;margin:0 0 12px;text-align:center;background:#1e222c}"+
".dvcl-qr{width:176px;height:176px;margin:8px auto;display:flex;align-items:center;justify-content:center;background:#fff;border-radius:12px;padding:6px;box-sizing:content-box}"+
".dvcl-upi{display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700;word-break:break-all}"+
".dvcl-upi button{border:1px solid #3a3e4a;background:#262b38;color:#eef1ff;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer}"+
".dvcl-form label{display:block;font-size:12.5px;font-weight:700;color:#9aa6d1;margin:10px 0 4px}"+
".dvcl-form input{width:100%;box-sizing:border-box;border:1.5px solid #2c3140;border-radius:12px;padding:12px;font-size:16px;font-family:inherit;background:#12141a;color:#eef1ff}"+
".dvcl-err{color:#ff7d92;font-size:13px;margin:8px 0 0;min-height:1em}"+
".dvcl-small{font-size:12.5px;color:#7c869f;text-align:center;margin:12px 0 0}"+
".dvcl-small a,.dvcl-small u{color:#47e0b5;font-weight:700;text-decoration:underline;cursor:pointer}";
    document.head.appendChild(st);
  }

  /* ---------- reminder banner ---------- */
  function showBanner(text,btn){
    if(banner)banner.remove();
    banner=document.createElement("div");
    banner.className="dvcl-banner";
    banner.innerHTML="<span>"+esc(text)+"</span><button type=\"button\" class=\"go\">"+esc(btn)+"</button>"+
      (btn==="Renew"?"<button type=\"button\" class=\"x\" aria-label=\"Dismiss\">×</button>":"");
    document.body.insertBefore(banner,document.body.firstChild);
    $(".go",banner).onclick=function(){openSheet(true);};
    var x=$(".x",banner);
    if(x)x.onclick=function(){
      try{localStorage.setItem("dvclBanner",String(new Date().toDateString()));}catch(e){}
      banner.remove();banner=null;
    };
  }

  function bannerDismissedToday(){
    try{return localStorage.getItem("dvclBanner")===String(new Date().toDateString());}catch(e){return false;}
  }

  /* ---------- renewal sheet ---------- */
  /* the phone's Back button closes the open sheet (see DVC.pushLayer in common.js) */
  var layerId=0;
  function ensureLayer(){
    if(layerId||!window.DVC||!DVC.pushLayer)return;
    layerId=DVC.pushLayer(function(){layerId=0;closeSheet(true);});
  }

  /* swap=true only replaces what is on screen; anything else closes the sheet */
  function closeSheet(swap){
    if(pollTimer){clearInterval(pollTimer);pollTimer=0;}
    if(overlay){overlay.remove();overlay=null;}
    document.documentElement.style.overflow="";
    if(swap!==true&&layerId){
      var id=layerId;
      layerId=0;
      DVC.popLayer(id);
    }
  }

  function waLink(text){
    var n=(data&&data.settings&&data.settings.whatsapp)||"";
    return "https://wa.me/"+n+"?text="+encodeURIComponent(text||"Hi, I need help with my Digital Visiting Card subscription.");
  }

  function savings(plans){
    var m=null,y=null;
    plans.forEach(function(p){
      if(p.days===30&&!m)m=p;
      if(p.days===365&&!y)y=p;
    });
    return m&&y&&(m.price*12>y.price)?{id:y.planId,amt:m.price*12-y.price}:null;
  }

  function openSheet(dismissible){
    if(!data)return;
    addStyles();
    closeSheet(true);
    var s=stateOf(data);
    overlayState=s;
    var expired=(s==="grace"||s==="expired"||s==="blocked");
    var plans=data.plans||[];
    if(!chosenPlan||!plans.some(function(p){return p.planId===chosenPlan;})){
      var best=plans.filter(function(p){return p.badge;})[0]||plans[0];
      chosenPlan=best?best.planId:"";
    }
    shownMethod=data.method||null;
    var sv=savings(plans);

    var title=expired?"Your free access has ended":"Renew your subscription";
    var lead;
    if(s==="blocked"){
      lead="Your access is paused. Please contact us on WhatsApp and we will sort it out together.";
    }else if(expired){
      lead="We hope the Digital Visiting Card has been useful to you. To keep creating and editing cards, please choose a plan below.";
    }else{
      lead="Your access ends in "+Math.max(0,daysLeft(data))+" day"+(daysLeft(data)===1?"":"s")+". Renew now and the new period starts after your current one ends — nothing is lost.";
    }
    var safe=expired?
      "<div class=\"dvcl-safe\"><span>🔒</span><span>Your cards and saved contacts are safe. Nothing has been deleted."+
      (s==="grace"?" People can still view your cards for "+graceLeft(data)+" more day"+(graceLeft(data)===1?"":"s")+".":" Your cards stay stored and come back the moment you renew.")+"</span></div>":"";

    var pend=data.pending>0?
      "<div class=\"dvcl-pend\">⏳ We received your payment details and are verifying them. This usually takes a few hours. You do not need to pay again.</div>":"";

    var planHtml=plans.map(function(p){
      var per=p.days===30?"per month":p.days===365?"per year":"for "+p.days+" days";
      var note=(sv&&sv.id===p.planId)?"Save "+rupees(sv.amt)+" a year":(p.days+" days");
      return "<button type=\"button\" class=\"dvcl-plan"+(p.planId===chosenPlan?" on":"")+"\" data-plan=\""+esc(p.planId)+"\">"+
        (p.badge?"<span class=\"dvcl-badge\">"+esc(p.badge)+"</span>":"")+
        "<span><b>"+esc(p.name)+"</b><small>"+esc(note)+"</small></span>"+
        "<span class=\"pr\">"+rupees(p.price)+"<small style=\"display:block;font-weight:500\">"+per+"</small></span></button>";
    }).join("");

    overlay=document.createElement("div");
    overlay.className="dvcl-ov";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.innerHTML=
      "<div class=\"dvcl-sheet\">"+
      "<div class=\"dvcl-grab\"></div><div class=\"dvcl-top\"><h2>"+esc(title)+"</h2></div><p>"+esc(lead)+"</p>"+safe+pend+
      "<div id=\"dvclBody\">"+(s==="blocked"?"":
        "<div class=\"dvcl-plans\">"+planHtml+"</div>"+
        "<button type=\"button\" class=\"dvcl-btn\" id=\"dvclContinue\">Continue to pay</button>")+
      "</div>"+
      (dismissible?"<button type=\"button\" class=\"dvcl-btn alt\" id=\"dvclClose\">Not now</button>":
        "<button type=\"button\" class=\"dvcl-btn alt\" id=\"dvclCheck\">I have already paid — check again</button>")+
      "<p class=\"dvcl-small\">"+esc((data.settings&&data.settings.supportText)||"Need help?")+" <a href=\""+esc(waLink())+"\" target=\"_blank\" rel=\"noopener\">WhatsApp us</a></p>"+
      "</div>";
    document.body.appendChild(overlay);
    document.documentElement.style.overflow="hidden";
    if(dismissible)ensureLayer();

    overlay.addEventListener("click",function(e){
      var pb=e.target.closest&&e.target.closest(".dvcl-plan");
      if(pb){
        chosenPlan=pb.getAttribute("data-plan");
        overlay.querySelectorAll(".dvcl-plan").forEach(function(b){
          b.classList.toggle("on",b===pb);
        });
      }
    });
    var cont=$("#dvclContinue",overlay);
    if(cont)cont.onclick=showPay;
    var cl=$("#dvclClose",overlay);
    if(cl)cl.onclick=closeSheet;
    var ck=$("#dvclCheck",overlay);
    if(ck)ck.onclick=function(){
      ck.textContent="Checking...";
      refresh(true).then(function(){
        if(isOk()){closeSheet();return;}
        if(overlay){ck.textContent="Not yet — check again in a little while";}
      });
    };

    /* waiting for approval: look again every 45 seconds */
    if(data.pending>0){
      pollTimer=setInterval(function(){
        refresh(true).then(function(){if(isOk())closeSheet();});
      },45000);
    }
  }

  function upiLink(m,plan){
    return "upi://pay?pa="+encodeURIComponent(m.upiId)+
      "&pn="+encodeURIComponent(m.payeeName||"Digital Visiting Card")+
      "&am="+encodeURIComponent(plan.price)+
      "&cu=INR&tn="+encodeURIComponent("DigiCard "+plan.name);
  }

  function loadQrLib(cb){
    if(window.QRCode)return cb();
    var js=document.createElement("script");
    js.src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    js.onload=cb;
    js.onerror=function(){cb();};
    document.head.appendChild(js);
  }

  function showPay(){
    var plan=(data.plans||[]).filter(function(p){return p.planId===chosenPlan;})[0];
    var m=shownMethod;
    var body=$("#dvclBody",overlay);
    if(!plan||!m){
      body.innerHTML="<p>Payments are not available right now. Please contact us on WhatsApp.</p>";
      return;
    }
    var savedPhone="";
    try{savedPhone=localStorage.getItem("dvclPhone")||"";}catch(e){}
    var savedName="";
    try{savedName=localStorage.getItem("dvclName")||"";}catch(e){}

    var payBox;
    if(m.type==="LINK"){
      payBox="<div class=\"dvcl-pay\"><p style=\"margin:0 0 10px\">Pay <b>"+rupees(plan.price)+"</b> for the "+esc(plan.name)+" plan</p>"+
        "<a class=\"dvcl-btn\" style=\"margin:0\" href=\""+esc(m.link)+"\" target=\"_blank\" rel=\"noopener\">Open payment page</a></div>";
    }else{
      var link=upiLink(m,plan);
      payBox="<div class=\"dvcl-pay\"><p style=\"margin:0\">Pay <b>"+rupees(plan.price)+"</b> for the "+esc(plan.name)+" plan</p>"+
        "<a class=\"dvcl-btn\" style=\"margin:10px 0 0\" href=\""+esc(link)+"\">Open UPI app</a>"+
        "<p class=\"dvcl-small\">or scan this QR with any UPI app</p>"+
        "<div class=\"dvcl-qr\" id=\"dvclQr\"></div>"+
        "<div class=\"dvcl-upi\"><span id=\"dvclUpi\">"+esc(m.upiId)+"</span><button type=\"button\" id=\"dvclCopy\">Copy</button></div></div>";
    }

    body.innerHTML=payBox+
      "<form class=\"dvcl-form\" id=\"dvclForm\" novalidate>"+
      "<p style=\"margin:0\"><b>After paying</b>, enter the details below so we can activate your plan.</p>"+
      "<label for=\"dvclUtr\">UTR / reference number (12 digits)</label>"+
      "<input id=\"dvclUtr\" inputmode=\"numeric\" maxlength=\"12\" autocomplete=\"off\" placeholder=\"e.g. 412345678901\">"+
      "<label for=\"dvclName\">Your name</label>"+
      "<input id=\"dvclName\" autocomplete=\"name\" value=\""+esc(savedName)+"\">"+
      "<label for=\"dvclPhone\">Phone number</label>"+
      "<input id=\"dvclPhone\" inputmode=\"numeric\" maxlength=\"10\" autocomplete=\"tel-national\" value=\""+esc(savedPhone)+"\">"+
      "<div class=\"dvcl-err\" id=\"dvclErr\" role=\"alert\"></div>"+
      "<button type=\"submit\" class=\"dvcl-btn\" id=\"dvclSend\" style=\"margin-top:10px\">I have paid</button>"+
      "<button type=\"button\" class=\"dvcl-btn alt\" id=\"dvclBack\">Back to plans</button></form>";

    $("#dvclBack",overlay).onclick=function(){openSheet(!!$("#dvclClose",overlay));};

    var copy=$("#dvclCopy",overlay);
    if(copy)copy.onclick=function(){
      try{navigator.clipboard.writeText(m.upiId);copy.textContent="Copied";}catch(e){}
    };

    var qrBox=$("#dvclQr",overlay);
    if(qrBox){
      loadQrLib(function(){
        if(!window.QRCode||!qrBox.isConnected)return;
        try{new window.QRCode(qrBox,{text:upiLink(m,plan),width:176,height:176,correctLevel:window.QRCode.CorrectLevel.M});}
        catch(e){qrBox.textContent="QR unavailable";}
      });
    }

    var form=$("#dvclForm",overlay);
    form.onsubmit=function(ev){
      ev.preventDefault();
      var err=$("#dvclErr",overlay);
      var utr=$("#dvclUtr",overlay).value.replace(/\s/g,"");
      var name=$("#dvclName",overlay).value.trim();
      var phone=$("#dvclPhone",overlay).value.replace(/\D/g,"");
      if(!/^\d{12}$/.test(utr)){err.textContent="The UTR / reference number is 12 digits. You can find it in your UPI app's payment details.";return;}
      if(!name){err.textContent="Please enter your name.";return;}
      if(phone.length!==10){err.textContent="Please enter a 10-digit phone number.";return;}
      err.textContent="";
      var btn=$("#dvclSend",overlay);
      btn.disabled=true;btn.textContent="Sending...";
      try{localStorage.setItem("dvclPhone",phone);localStorage.setItem("dvclName",name);}catch(e){}
      DVC.post({action:"payrequest",appId:DVC.getAppId(),planId:plan.planId,methodId:m.methodId,utr:utr,name:name,phone:phone})
        .then(function(){
          data.pending=(data.pending||0)+1;
          writeCache(data);
          body.innerHTML=
            "<div class=\"dvcl-safe\"><span>✅</span><span>Thank you! We received your payment details. We will verify and activate your plan — usually within a few hours.</span></div>"+
            "<a class=\"dvcl-btn alt\" target=\"_blank\" rel=\"noopener\" href=\""+esc(waLink("Hi, I paid "+rupees(plan.price)+" for the "+plan.name+" plan. UTR "+utr+"."))+"\">Message us on WhatsApp</a>";
          pollTimer=setInterval(function(){
            refresh(true).then(function(){if(isOk())closeSheet();});
          },45000);
        })
        .catch(function(e){
          btn.disabled=false;btn.textContent="I have paid";
          err.textContent=(e&&e.message)||"Could not send. Please try again.";
        });
    };
  }


  /* ---------- home chip + "My subscription" sheet ---------- */
  function dateOf(v){
    var d=new Date(v);
    return isNaN(d)?"-":d.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  }

  function currentSegment(){
    var now=Date.now(),cur=null,next=[];
    (data.payments||[]).forEach(function(p){
      var a=Date.parse(p.startsAt),b=Date.parse(p.endsAt);
      if(a<=now&&now<=b)cur=p;
      else if(a>now)next.push(p);
    });
    next.sort(function(x,y){return Date.parse(x.startsAt)-Date.parse(y.startsAt);});
    return{cur:cur,next:next};
  }

  function updateChip(){
    var chip=document.getElementById("subChip");
    if(!chip||!data)return;
    var s=stateOf(data);
    if(s==="unknown"){chip.classList.add("hidden");return;}
    var d=daysLeft(data),rd=(data.settings&&data.settings.reminderDays)||7;
    var cls="",txt;
    if(s==="trial"||s==="active"){
      var label=s==="trial"?"Trial":"Active";
      if(d<=rd){cls="amb";txt="Ends in "+Math.max(0,d)+" day"+(d===1?"":"s");}
      else txt=label+" · "+d+" days left";
    }else{cls="red";txt="Expired – Renew";}
    chip.className="sub-chip"+(cls?" "+cls:"");
    chip.innerHTML="<i></i>"+esc(txt)+" ›";
    chip.onclick=openDetails;
  }

  function openDetails(){
    if(!data)return;
    addStyles();
    closeSheet(true);
    var s=stateOf(data),ok=(s==="trial"||s==="active");
    var seg=currentSegment();
    var d=daysLeft(data);
    var st={trial:["Free trial",""],active:["Active",""],grace:["Grace period","amb"],expired:["Expired","red"],blocked:["Paused","red"]}[s]||["",""];
    if(ok&&d<=((data.settings&&data.settings.reminderDays)||7))st[1]="amb";

    var total,start=Date.parse(data.startedAt)||0,exp=Date.parse(data.license.expiresAt)||0;
    if(seg.cur)total=(Date.parse(seg.cur.endsAt)-Date.parse(seg.cur.startsAt))/DAY;
    else total=Math.max(1,Math.round((exp-start)/DAY))||90;
    var elapsed=ok?Math.min(100,Math.max(0,100-(d/Math.max(1,total))*100)):100;

    var big;
    if(ok){
      big="<div class=\"n\">"+Math.max(0,d)+" <small>day"+(d===1?"":"s")+" left</small></div>"+
        "<div class=\"p\">"+(s==="trial"?"Your free access ends on ":"Your plan ends on ")+esc(dateOf(data.license.expiresAt))+"</div>"+
        "<div class=\"dvcl-bar\"><i style=\"width:"+elapsed+"%\"></i></div>"+
        "<div class=\"dvcl-mt\"><span>"+(seg.cur?esc(seg.cur.planName)+" plan · ":"")+"Started "+esc(dateOf(seg.cur?seg.cur.startsAt:data.startedAt))+"</span><b>"+(ok&&s==="trial"?"Plans from "+rupees(Math.min.apply(null,(data.plans||[{price:99}]).map(function(p){return p.price;}))):"")+"</b></div>";
    }else{
      big="<div class=\"n\">"+(s==="blocked"?"Paused":"Expired")+"</div>"+
        "<div class=\"p\">Ended on "+esc(dateOf(data.license.expiresAt))+"</div>"+
        "<div class=\"dvcl-bar\"><i style=\"width:100%;background:#3a3e4a\"></i></div>"+
        "<div class=\"dvcl-mt\"><span>"+(s==="grace"?"Cards visible to others until <b>"+esc(dateOf(data.license.graceEndsAt))+"</b>":"Your cards are paused for viewers")+"</span></div>";
    }

    var extra="";
    if(seg.next.length){
      extra+="<div class=\"dvcl-info\">🔁 <b>Up next:</b> "+seg.next.map(function(p){return esc(p.planName)+" plan starts "+esc(dateOf(p.startsAt));}).join(", ")+"</div>";
    }
    if(data.pending>0){
      extra+="<div class=\"dvcl-pend\">⏳ We are verifying your payment. This usually takes a few hours. You do not need to pay again.</div>";
    }

    var hist=(data.history||[]).map(function(h){
      var tg=h.status==="Approved"?"":(h.status==="Pending"?" y":" r");
      return "<div class=\"dvcl-hr\"><span>"+esc(h.planName)+" plan<s>"+esc(dateOf(h.createdAt))+(h.utr?" · UTR …"+esc(h.utr):"")+"</s></span><span><b>"+rupees(h.amount)+"</b> <span class=\"dvcl-tag"+tg+"\">"+esc(h.status)+"</span></span></div>";
    }).join("")||"<div class=\"dvcl-hr\"><span>No payments yet.</span></div>";

    var id=DVC.getAppId();
    overlay=document.createElement("div");
    overlay.className="dvcl-ov";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.innerHTML=
      "<div class=\"dvcl-sheet\"><div class=\"dvcl-grab\"></div>"+
      "<div class=\"dvcl-top\"><h2>My subscription</h2><span class=\"dvcl-pill"+(st[1]?" "+st[1]:"")+"\">"+esc(st[0])+"</span></div>"+
      "<div class=\"dvcl-big\">"+big+"</div>"+extra+
      "<div class=\"dvcl-note\">🔒 Your cards and saved contacts are always safe.</div>"+
      "<button type=\"button\" class=\"dvcl-lnk\" id=\"dvclHist\">Payment history <span>›</span></button>"+
      "<div class=\"dvcl-hist\" id=\"dvclHistBox\" style=\"display:none\">"+hist+"</div>"+
      "<a class=\"dvcl-lnk\" target=\"_blank\" rel=\"noopener\" href=\""+esc(waLink())+"\">Help on WhatsApp <span>›</span></a>"+
      "<button type=\"button\" class=\"dvcl-btn\" id=\"dvclRenew\">"+(ok?"Renew / choose a plan":"Renew now")+"</button>"+
      "<button type=\"button\" class=\"dvcl-btn alt\" id=\"dvclDone\">Close</button>"+
      "<div class=\"dvcl-small\">Device ID "+esc(id.slice(0,8))+" · <u id=\"dvclCopyId\">Copy</u></div></div>";
    document.body.appendChild(overlay);
    document.documentElement.style.overflow="hidden";
    ensureLayer();

    overlay.addEventListener("click",function(e){if(e.target===overlay)closeSheet();});
    $("#dvclDone",overlay).onclick=closeSheet;
    $("#dvclRenew",overlay).onclick=function(){openSheet(true);};
    $("#dvclHist",overlay).onclick=function(){
      var b=$("#dvclHistBox",overlay);
      b.style.display=b.style.display==="none"?"block":"none";
    };
    $("#dvclCopyId",overlay).onclick=function(){
      try{navigator.clipboard.writeText(id);this.textContent="Copied";}catch(e){}
    };
  }

  /* ---------- status ---------- */
  function apply(){
    updateChip();
    if(MODE==="quiet")return;
    var s=stateOf(data);
    if(s==="unknown")return;
    addStyles();

    if(s==="trial"||s==="active"){
      if(overlay)closeSheet();
      var d=daysLeft(data);
      var rd=(data.settings&&data.settings.reminderDays)||7;
      if(d<=rd&&!bannerDismissedToday()){
        showBanner("Your access ends in "+Math.max(0,d)+" day"+(d===1?"":"s")+". Renew anytime — your cards stay safe.","Renew");
      }else if(banner){banner.remove();banner=null;}
      return;
    }

    /* grace / expired / blocked */
    if(MODE==="soft"){
      showBanner("Your free access has ended. Your saved contacts are safe.","Renew now");
      return;
    }
    if(!overlay||overlayState!==s)openSheet(false);
  }

  function refresh(force){
    return DVC.get("?action=license&appId="+encodeURIComponent(DVC.getAppId()),{retries:1}).then(function(res){
      data=res;
      writeCache(res);
      apply();
      window.dispatchEvent(new CustomEvent("dvc-license",{detail:res}));
      return res;
    }).catch(function(){return data;});
  }

  function start(){
    /* the link-preview screenshot taken by the server must not start a trial */
    if(/[?&]shot=1/.test(location.search))return;

    var c=readCache();
    if(c){data=c;apply();}
    refresh(false);
  }

  /* the server said "renew first" (402) */
  window.addEventListener("dvc-license-required",function(){
    refresh(true).then(function(){
      if(MODE!=="quiet"&&data&&!isOk()&&!overlay)openSheet(false);
    });
  });

  window.DVCL={
    ownerOk:function(){return isOk();},
    state:function(){return stateOf(data);},
    open:function(){if(data)openDetails();},
    refresh:refresh
  };

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);
  else start();
})();
