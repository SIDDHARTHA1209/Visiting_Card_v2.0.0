/*
  Support form (support.js)

  A "Help & Support" button on the home page opens a small form
  (name, subject, problem). Pressing Send opens WhatsApp with the whole
  message written for the support number below.
*/
(function(){
  "use strict";

  /* country code + number, digits only */
  var SUPPORT_WHATSAPP="918310123185";

  var SUBJECTS=[
    "Payment or subscription",
    "Creating a card",
    "Editing a card",
    "QR code or sharing",
    "Saved cards",
    "Something is not working",
    "Suggestion",
    "Other"
  ];

  var overlay=null,layerId=0;

  function esc(s){
    return String(s==null?"":s).replace(/[&<>"']/g,function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function $(s,r){return (r||document).querySelector(s);}

  function addStyles(){
    if($("#dvcsStyle"))return;
    var st=document.createElement("style");
    st.id="dvcsStyle";
    st.textContent=
".support-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin:14px 0 0;padding:12px;border-radius:14px;border:1px solid #2a2e38;background:#171a22;color:#d9f3ec;font:800 14px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer}"+
".support-btn:hover{background:#1c2029}"+
".support-btn svg{width:18px;height:18px}"+
".dvcs-ov{position:fixed;inset:0;z-index:9500;background:rgba(8,10,16,.66);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);display:flex;align-items:flex-end;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}"+
"@media(min-width:620px){.dvcs-ov{align-items:center}}"+
".dvcs-sheet{width:100%;max-width:460px;max-height:94vh;overflow:auto;background:#171a22;color:#eef1ff;border-radius:22px 22px 0 0;border-top:1px solid #2a2e38;padding:10px 16px 22px;box-shadow:0 -10px 40px rgba(0,0,0,.45)}"+
"@media(min-width:620px){.dvcs-sheet{border-radius:22px;border:1px solid #2a2e38}}"+
".dvcs-grab{width:38px;height:4px;border-radius:4px;background:#3a3e4a;margin:0 auto 14px}"+
".dvcs-sheet h2{margin:0 0 4px;font-size:20px}"+
".dvcs-sheet p{margin:0 0 6px;color:#9aa6d1;font-size:13.5px;line-height:1.5}"+
".dvcs-sheet label{display:block;font-size:12.5px;font-weight:700;color:#9aa6d1;margin:12px 0 5px}"+
".dvcs-sheet input,.dvcs-sheet select,.dvcs-sheet textarea{width:100%;box-sizing:border-box;border:1.5px solid #2c3140;border-radius:12px;padding:12px;font-size:16px;font-family:inherit;background:#12141a;color:#eef1ff}"+
".dvcs-sheet textarea{min-height:110px;resize:vertical}"+
".dvcs-sheet input:focus,.dvcs-sheet select:focus,.dvcs-sheet textarea:focus{outline:none;border-color:#2dd4a7}"+
".dvcs-cnt{text-align:right;font-size:11.5px;color:#7c869f;margin-top:3px}"+
".dvcs-err{color:#ff7d92;font-size:13px;min-height:1.2em;margin-top:8px}"+
".dvcs-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:0;border-radius:14px;padding:14px;background:#0f7a6e;color:#fff;font:700 15px system-ui,sans-serif;cursor:pointer;margin-top:10px}"+
".dvcs-btn.alt{background:#262b38;color:#eef1ff}";
    document.head.appendChild(st);
  }

  function close(fromBack){
    if(overlay){overlay.remove();overlay=null;}
    document.documentElement.style.overflow="";
    if(fromBack!==true&&layerId){
      var id=layerId;
      layerId=0;
      if(window.DVC&&DVC.popLayer)DVC.popLayer(id);
    }
  }

  function open(){
    addStyles();
    if(overlay)return;

    var savedName="";
    try{savedName=localStorage.getItem("dvclName")||localStorage.getItem("dvcsName")||"";}catch(e){}

    overlay=document.createElement("div");
    overlay.className="dvcs-ov";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.innerHTML=
      "<form class=\"dvcs-sheet\" id=\"dvcsForm\" novalidate>"+
      "<div class=\"dvcs-grab\"></div>"+
      "<h2>Help &amp; Support</h2>"+
      "<p>Tell us what you need. Pressing Send opens WhatsApp with your message ready to send to our team.</p>"+
      "<label for=\"dvcsName\">Your name</label>"+
      "<input id=\"dvcsName\" autocomplete=\"name\" maxlength=\"80\" value=\""+esc(savedName)+"\">"+
      "<label for=\"dvcsSubject\">Subject</label>"+
      "<select id=\"dvcsSubject\">"+
        SUBJECTS.map(function(s){return "<option>"+esc(s)+"</option>";}).join("")+
      "</select>"+
      "<label for=\"dvcsMsg\">Describe your problem</label>"+
      "<textarea id=\"dvcsMsg\" maxlength=\"1000\" placeholder=\"Please write what happened and what you were trying to do.\"></textarea>"+
      "<div class=\"dvcs-cnt\"><span id=\"dvcsCount\">0</span>/1000</div>"+
      "<div class=\"dvcs-err\" id=\"dvcsErr\" role=\"alert\"></div>"+
      "<button type=\"submit\" class=\"dvcs-btn\">Send on WhatsApp</button>"+
      "<button type=\"button\" class=\"dvcs-btn alt\" id=\"dvcsCancel\">Cancel</button>"+
      "</form>";
    document.body.appendChild(overlay);
    document.documentElement.style.overflow="hidden";

    if(window.DVC&&DVC.pushLayer){
      layerId=DVC.pushLayer(function(){layerId=0;close(true);});
    }

    overlay.addEventListener("click",function(e){if(e.target===overlay)close();});
    $("#dvcsCancel",overlay).onclick=function(){close();};
    var ta=$("#dvcsMsg",overlay);
    ta.addEventListener("input",function(){$("#dvcsCount",overlay).textContent=ta.value.length;});

    $("#dvcsForm",overlay).onsubmit=function(ev){
      ev.preventDefault();
      var name=$("#dvcsName",overlay).value.trim();
      var subject=$("#dvcsSubject",overlay).value;
      var msg=ta.value.trim();
      var err=$("#dvcsErr",overlay);

      if(!name){err.textContent="Please enter your name.";return;}
      if(msg.length<5){err.textContent="Please describe your problem in a few words.";return;}
      err.textContent="";

      try{localStorage.setItem("dvcsName",name);}catch(e){}

      var id="";
      try{id=(window.DVC&&DVC.getAppId&&DVC.getAppId()||"").slice(0,8);}catch(e){}

      var text=
        "*Support request – Digital Visiting Card*\n\n"+
        "*Name:* "+name+"\n"+
        "*Subject:* "+subject+"\n"+
        "*Problem:* "+msg+
        (id?"\n\n_Device ID: "+id+"_":"");

      var url="https://wa.me/"+SUPPORT_WHATSAPP+"?text="+encodeURIComponent(text);
      var w=null;
      try{w=window.open(url,"_blank","noopener");}catch(e){}
      if(!w)location.href=url;
      close();
    };

    setTimeout(function(){
      var f=$(savedName?"#dvcsMsg":"#dvcsName",overlay);
      if(f)f.focus();
    },50);
  }

  function start(){
    addStyles();
    var b=document.getElementById("supportBtn");
    if(b)b.addEventListener("click",open);
  }

  window.DVCS={open:open};

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);
  else start();
})();
