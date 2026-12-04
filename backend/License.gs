/* =====================================================================
   LICENCE / SUBSCRIPTION  (separate file: License.gs)

   - Data lives in its OWN Google spreadsheet (ID kept in the Script
     property LICENSE_SHEET_ID). Run setupLicenseSheets() once to create it.
   - One licence per device (appId) covers the whole app.
   - States: trial | active | grace | expired | blocked
       trial/active  -> owner can use the app, cards are public
       grace         -> owner sees the renewal screen, cards are STILL public
       expired       -> owner sees the renewal screen, cards show "inactive"
       blocked       -> same as expired (set by the admin)
   - Viewers (people opening a card link) are never asked to pay.
   ===================================================================== */

const LIC={
  PROP_ID:"LICENSE_SHEET_ID",
  LICENSES:"Licenses",
  REQUESTS:"Requests",
  PAYMENTS:"Payments",
  METHODS:"PaymentMethods",
  PLANS:"Plans",
  SETTINGS:"Settings",
  LOG:"ChangeLog",
  CACHE_SECONDS:120,
  DAY:86400000
};

const LIC_HEADERS={
  Licenses:["appId","phone","firstSeen","expiresAt","paid","blocked","lastSeen","note"],
  Requests:["requestId","createdAt","appId","planId","planName","amount","days","utr","name","phone","methodId","upiId","status","decidedAt","note"],
  Payments:["paymentId","approvedAt","requestId","appId","name","phone","planId","planName","amount","days","utr","methodId","upiId","newExpiry"],
  PaymentMethods:["methodId","label","type","upiId","payeeName","link","active","hidden","createdAt"],
  Plans:["planId","name","days","price","badge","active"],
  Settings:["key","value"],
  ChangeLog:["at","action","detail"]
};

const LIC_DEFAULT_SETTINGS=[
  ["trialDays","90"],
  ["graceDays","7"],
  ["reminderDays","7"],
  ["whatsapp","919999999999"],
  ["supportText","Need help? Message us on WhatsApp."]
];

/* ---------- one-time setup (run from the Apps Script editor) ---------- */

function setupLicenseSheets(){
  const props=PropertiesService.getScriptProperties();
  let id=props.getProperty(LIC.PROP_ID);
  let ss=null;

  if(id){
    try{ss=SpreadsheetApp.openById(id);}catch(e){ss=null;}
  }

  if(!ss){
    ss=SpreadsheetApp.create("DigiCard Licences");
    props.setProperty(LIC.PROP_ID,ss.getId());
  }

  Object.keys(LIC_HEADERS).forEach(function(name){
    lic_sheet_(ss,name);
  });

  const first=ss.getSheetByName("Sheet1");
  if(first&&ss.getSheets().length>1&&first.getLastRow()===0){
    try{ss.deleteSheet(first);}catch(e){}
  }

  /* default settings */
  const settings=lic_sheet_(ss,LIC.SETTINGS);
  if(settings.getLastRow()<2){
    lic_append_(settings,LIC_DEFAULT_SETTINGS);
  }

  /* default plans */
  const plans=lic_sheet_(ss,LIC.PLANS);
  if(plans.getLastRow()<2){
    lic_append_(plans,[
      ["monthly","Monthly","30","99","","true"],
      ["yearly","Yearly","365","999","Best value","true"]
    ]);
  }

  /* two EXAMPLE payment methods - edit them from the admin panel */
  const methods=lic_sheet_(ss,LIC.METHODS);
  if(methods.getLastRow()<2){
    const now=new Date().toISOString();
    lic_append_(methods,[
      ["pm1","Example UPI 1 (edit me)","UPI","example1@upi","Digital Visiting Card","","true","false",now],
      ["pm2","Example UPI 2 (edit me)","UPI","example2@upi","Digital Visiting Card","","false","false",now]
    ]);
  }

  lic_log_("setup","Licence spreadsheet ready");
  Logger.log("Licence spreadsheet: "+ss.getUrl());
  return ss.getUrl();
}

/* ---------- low level helpers ---------- */

function lic_ss_(){
  const id=PropertiesService.getScriptProperties().getProperty(LIC.PROP_ID);
  if(!id)throw new Error("Licence spreadsheet is not set up. Run setupLicenseSheets() once.");
  return SpreadsheetApp.openById(id);
}

function lic_sheet_(ss,name){
  let sheet=ss.getSheetByName(name);
  if(!sheet){
    sheet=ss.insertSheet(name);
  }
  const headers=LIC_HEADERS[name];
  const range=sheet.getRange(1,1,1,headers.length);
  const cur=range.getValues()[0];
  let ok=true;
  for(let i=0;i<headers.length;i++){
    if(String(cur[i]||"")!==headers[i]){ok=false;break;}
  }
  if(!ok){
    const blank=cur.every(function(v){return String(v||"").trim()==="";});
    if(blank)range.setValues([headers]);
    else throw new Error("Header mismatch in licence sheet "+name+".");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function lic_getSheet_(name){
  return lic_sheet_(lic_ss_(),name);
}

function lic_append_(sheet,rows){
  if(!rows.length)return;
  const start=sheet.getLastRow()+1;
  const range=sheet.getRange(start,1,rows.length,rows[0].length);
  range.setNumberFormat("@");
  range.setValues(rows.map(function(r){
    return r.map(function(v){return v===undefined||v===null?"":String(v);});
  }));
}

function lic_text_(v){
  if(v instanceof Date)return v.toISOString();
  return v===undefined||v===null?"":String(v).trim();
}

/* all rows as objects, plus the sheet row number */
function lic_rows_(name){
  const sheet=lic_getSheet_(name);
  const headers=LIC_HEADERS[name];
  const last=sheet.getLastRow();
  if(last<2)return{sheet:sheet,rows:[]};
  const values=sheet.getRange(2,1,last-1,headers.length).getValues();
  const rows=values.map(function(r,i){
    const o={_row:i+2};
    headers.forEach(function(h,c){o[h]=lic_text_(r[c]);});
    return o;
  });
  return{sheet:sheet,rows:rows};
}

function lic_setCell_(sheet,row,name,header,value){
  const col=LIC_HEADERS[name].indexOf(header)+1;
  const cell=sheet.getRange(row,col);
  cell.setNumberFormat("@");
  cell.setValue(String(value===undefined||value===null?"":value));
}

function lic_log_(action,detail){
  try{
    lic_append_(lic_getSheet_(LIC.LOG),[[new Date().toISOString(),action,detail||""]]);
  }catch(e){}
}

function lic_id_(prefix){
  return prefix+Utilities.getUuid().replace(/-/g,"").slice(0,10);
}

function lic_phone_(v){
  const d=String(v||"").replace(/\D/g,"");
  return d.length>=10?d.slice(-10):"";
}

function lic_num_(v,fallback){
  const n=Number(v);
  return isFinite(n)?n:fallback;
}

function lic_bool_(v){
  return String(v).toLowerCase()==="true";
}

function lic_settings_(){
  const cache=CacheService.getScriptCache();
  const cached=cache.get("lic:settings");
  if(cached)return JSON.parse(cached);

  const s={};
  LIC_DEFAULT_SETTINGS.forEach(function(r){s[r[0]]=r[1];});
  lic_rows_(LIC.SETTINGS).rows.forEach(function(r){
    if(r.key)s[r.key]=r.value;
  });
  cache.put("lic:settings",JSON.stringify(s),300);
  return s;
}

function lic_invalidate_(appId){
  const cache=CacheService.getScriptCache();
  cache.remove("lic:settings");
  cache.remove("lic:pub");
  if(appId){
    cache.remove("lic:st:"+appId);
    cache.remove("lic:hist:"+appId);
  }
}

/* ---------- licence state ---------- */

function lic_compute_(rec,settings){
  const now=Date.now();
  const graceDays=lic_num_(settings.graceDays,7);
  const exp=Date.parse(rec.expiresAt)||0;
  const blocked=lic_bool_(rec.blocked);
  const paid=lic_bool_(rec.paid);
  let state;

  if(blocked)state="blocked";
  else if(now<=exp)state=paid?"active":"trial";
  else if(now<=exp+graceDays*LIC.DAY)state="grace";
  else state="expired";

  return{
    state:state,
    paid:paid,
    expiresAt:rec.expiresAt,
    graceEndsAt:new Date(exp+graceDays*LIC.DAY).toISOString(),
    daysLeft:Math.ceil((exp-now)/LIC.DAY),
    ownerOk:state==="trial"||state==="active",
    cardsVisible:state==="trial"||state==="active"||state==="grace"
  };
}

/* find or create the licence row of a device */
function lic_ensure_(appId){
  const found=lic_rows_(LIC.LICENSES);
  for(let i=0;i<found.rows.length;i++){
    if(found.rows[i].appId===appId)return found.rows[i];
  }

  const settings=lic_settings_();
  const now=Date.now();
  const rec={
    appId:appId,
    phone:"",
    firstSeen:new Date(now).toISOString(),
    expiresAt:new Date(now+lic_num_(settings.trialDays,90)*LIC.DAY).toISOString(),
    paid:"false",
    blocked:"false",
    lastSeen:new Date(now).toISOString(),
    note:""
  };

  lic_append_(found.sheet,[LIC_HEADERS.Licenses.map(function(h){return rec[h];})]);
  rec._row=found.sheet.getLastRow();
  return rec;
}

/* status for a device. create=true starts the trial on first sight */
function lic_status_(appId,create){
  appId=clean_(appId);
  if(!appId)return{state:"trial",paid:false,ownerOk:true,cardsVisible:true,daysLeft:0};

  const cache=CacheService.getScriptCache();
  const key="lic:st:"+appId;
  const cached=cache.get(key);
  if(cached)return JSON.parse(cached);

  let rec=null;
  if(create){
    rec=lic_ensure_(appId);
  }else{
    const rows=lic_rows_(LIC.LICENSES).rows;
    for(let i=0;i<rows.length;i++){
      if(rows[i].appId===appId){rec=rows[i];break;}
    }
  }

  if(!rec){
    /* never seen on the licence sheet: treat as fresh trial, do not store */
    const fresh={state:"trial",paid:false,ownerOk:true,cardsVisible:true,daysLeft:lic_num_(lic_settings_().trialDays,90)};
    cache.put(key,JSON.stringify(fresh),LIC.CACHE_SECONDS);
    return fresh;
  }

  const st=lic_compute_(rec,lic_settings_());
  cache.put(key,JSON.stringify(st),LIC.CACHE_SECONDS);
  return st;
}

/* owner check used before create / edit. Throws a 402-style error. */
function lic_requireOwner_(appId){
  /* licensing is optional: until setupLicenseSheets() has been run, nothing is blocked */
  if(!PropertiesService.getScriptProperties().getProperty(LIC.PROP_ID))return;
  const st=lic_status_(appId,true);
  if(!st.ownerOk){
    const err=new Error("Your free access has ended. Please renew to keep creating and editing cards.");
    err.licenseRequired=true;
    throw err;
  }
}

/* link the phone number to a licence (called when a card is created) */
function lic_linkPhone_(appId,phone){
  if(!PropertiesService.getScriptProperties().getProperty(LIC.PROP_ID))return;
  appId=clean_(appId);
  phone=lic_phone_(phone);
  if(!appId||!phone)return;

  try{
    withLock_(function(){
      const rec=lic_ensure_(appId);
      if(rec.phone===phone)return;

      const sheet=lic_getSheet_(LIC.LICENSES);
      lic_setCell_(sheet,rec._row,LIC.LICENSES,"phone",phone);

      /* same phone on another device that started earlier: do not give a new trial */
      if(!lic_bool_(rec.paid)){
        const rows=lic_rows_(LIC.LICENSES).rows;
        let best=Date.parse(rec.expiresAt)||0;
        rows.forEach(function(r){
          if(r.appId!==appId&&r.phone===phone){
            const e=Date.parse(r.expiresAt)||0;
            if(e&&e<best)best=e;
          }
        });
        if(best!==(Date.parse(rec.expiresAt)||0)){
          lic_setCell_(sheet,rec._row,LIC.LICENSES,"expiresAt",new Date(best).toISOString());
          lic_log_("trial-linked","Phone "+phone+" already had a trial; device "+appId.slice(0,8)+" shares its end date");
        }
      }
      lic_invalidate_(appId);
    });
  }catch(e){}
}

/* ---------- public API ---------- */

function lic_publicConfig_(){
  const settings=lic_settings_();
  const plans=lic_rows_(LIC.PLANS).rows
    .filter(function(p){return lic_bool_(p.active);})
    .map(function(p){
      return{planId:p.planId,name:p.name,days:lic_num_(p.days,30),price:lic_num_(p.price,0),badge:p.badge};
    });

  let method=null;
  lic_rows_(LIC.METHODS).rows.forEach(function(m){
    if(lic_bool_(m.active)&&!lic_bool_(m.hidden)&&!method){
      method={methodId:m.methodId,label:m.label,type:m.type,upiId:m.upiId,payeeName:m.payeeName,link:m.link};
    }
  });

  return{
    plans:plans,
    method:method,
    settings:{
      whatsapp:settings.whatsapp,
      supportText:settings.supportText,
      reminderDays:lic_num_(settings.reminderDays,7),
      graceDays:lic_num_(settings.graceDays,7),
      trialDays:lic_num_(settings.trialDays,90)
    }
  };
}

function getLicense_(appId){
  appId=clean_(appId);
  if(!appId)return{success:false,status:400,error:"App ID is required."};

  const st=lic_status_(appId,true);

  const cache=CacheService.getScriptCache();
  let pub=cache.get("lic:pub");
  pub=pub?JSON.parse(pub):null;
  if(!pub){
    pub=lic_publicConfig_();
    cache.put("lic:pub",JSON.stringify(pub),300);
  }

  /* touch lastSeen only occasionally, to keep the sheet quiet */
  let pending=0;
  const pkey="lic:pend:"+appId;
  const pc=cache.get(pkey);
  if(pc!==null&&pc!==undefined){
    pending=Number(pc)||0;
  }else{
    lic_rows_(LIC.REQUESTS).rows.forEach(function(r){
      if(r.appId===appId&&r.status==="Pending")pending++;
    });
    cache.put(pkey,String(pending),LIC.CACHE_SECONDS);
  }

  let mine=cache.get("lic:hist:"+appId);
  mine=mine?JSON.parse(mine):null;
  if(!mine){
    mine=lic_myHistory_(appId);
    cache.put("lic:hist:"+appId,JSON.stringify(mine),LIC.CACHE_SECONDS);
  }

  return{
    success:true,
    license:st,
    startedAt:mine.startedAt,
    payments:mine.payments,
    history:mine.history,
    plans:pub.plans,
    method:pub.method,
    settings:pub.settings,
    pending:pending,
    serverTime:new Date().toISOString()
  };
}

/* this device's own payments and requests (shown in "My subscription") */
function lic_myHistory_(appId){
  const rec=lic_rows_(LIC.LICENSES).rows.filter(function(r){return r.appId===appId;})[0];
  const payments=lic_rows_(LIC.PAYMENTS).rows
    .filter(function(r){return r.appId===appId;})
    .map(function(r){
      const end=Date.parse(r.newExpiry)||0;
      const days=lic_num_(r.days,0);
      return{planName:r.planName,amount:lic_num_(r.amount,0),days:days,approvedAt:r.approvedAt,
        startsAt:new Date(end-days*LIC.DAY).toISOString(),endsAt:r.newExpiry};
    });
  const history=lic_rows_(LIC.REQUESTS).rows
    .filter(function(r){return r.appId===appId;})
    .map(function(r){
      return{planName:r.planName,amount:lic_num_(r.amount,0),status:r.status,createdAt:r.createdAt,utr:String(r.utr||"").slice(-4)};
    }).reverse().slice(0,10);
  return{startedAt:rec?rec.firstSeen:"",payments:payments,history:history};
}

function submitPayRequest_(p){
  const appId=clean_(p.appId);
  const utr=String(p.utr||"").replace(/\s/g,"");
  const name=clean_(p.name).slice(0,80);
  const phone=lic_phone_(p.phone);
  const planId=clean_(p.planId);
  const methodId=clean_(p.methodId);

  if(!appId)throw new Error("App ID is required.");
  if(!/^\d{12}$/.test(utr))throw new Error("The UTR / reference number must be 12 digits.");
  if(!name)throw new Error("Please enter your name.");
  if(!phone)throw new Error("Please enter a valid 10-digit phone number.");

  const out=withLock_(function(){
    const plan=lic_rows_(LIC.PLANS).rows.filter(function(x){return x.planId===planId&&lic_bool_(x.active);})[0];
    if(!plan)throw new Error("That plan is not available any more. Please reopen the page.");

    const reqs=lic_rows_(LIC.REQUESTS);
    let pending=0;
    for(let i=0;i<reqs.rows.length;i++){
      const r=reqs.rows[i];
      if(r.utr===utr&&r.status!=="Rejected")throw new Error("This reference number was already submitted.");
      if(r.appId===appId&&r.status==="Pending")pending++;
    }
    if(pending>=3)throw new Error("You already have pending requests. Please wait for approval.");

    /* stamp the request with the method that was shown to the payer */
    const methods=lic_rows_(LIC.METHODS).rows;
    let method=methods.filter(function(m){return m.methodId===methodId;})[0];
    if(!method)method=methods.filter(function(m){return lic_bool_(m.active);})[0];

    const requestId=lic_id_("rq");
    lic_append_(reqs.sheet,[[
      requestId,new Date().toISOString(),appId,plan.planId,plan.name,plan.price,plan.days,
      utr,name,phone,method?method.methodId:"",method?method.upiId||method.link:"","Pending","",""
    ]]);

    CacheService.getScriptCache().remove("lic:pend:"+appId);
    CacheService.getScriptCache().remove("lic:hist:"+appId);
    return{success:true,requestId:requestId,pending:pending+1,_phone:phone};
  });

  /* outside the lock: the script lock is not re-entrant */
  lic_linkPhone_(appId,out._phone);
  delete out._phone;
  return out;
}

/* =====================================================================
   ADMIN
   ===================================================================== */

function lic_checkKey_(key){
  const saved=PropertiesService.getScriptProperties().getProperty("ADMIN_KEY");
  if(!saved)return{success:false,status:500,error:"ADMIN_KEY is not set in Script properties."};
  if(String(key||"")!==saved)return{success:false,status:401,error:"Wrong admin key."};
  return null;
}

function getAdminLicense_(key){
  const bad=lic_checkKey_(key);
  if(bad)return bad;

  const settings=lic_settings_();
  const licenses=lic_rows_(LIC.LICENSES).rows.map(function(r){
    const st=lic_compute_(r,settings);
    return{appId:r.appId,phone:r.phone,firstSeen:r.firstSeen,expiresAt:r.expiresAt,paid:st.paid,blocked:lic_bool_(r.blocked),state:st.state,daysLeft:st.daysLeft,note:r.note};
  });

  const methods=lic_rows_(LIC.METHODS).rows.map(function(m){
    return{methodId:m.methodId,label:m.label,type:m.type,upiId:m.upiId,payeeName:m.payeeName,link:m.link,active:lic_bool_(m.active),hidden:lic_bool_(m.hidden),createdAt:m.createdAt};
  });

  const plans=lic_rows_(LIC.PLANS).rows.map(function(p){
    return{planId:p.planId,name:p.name,days:lic_num_(p.days,0),price:lic_num_(p.price,0),badge:p.badge,active:lic_bool_(p.active)};
  });

  const requests=lic_rows_(LIC.REQUESTS).rows.map(function(r){
    return{requestId:r.requestId,createdAt:r.createdAt,appId:r.appId,planName:r.planName,amount:lic_num_(r.amount,0),days:lic_num_(r.days,0),utr:r.utr,name:r.name,phone:r.phone,methodId:r.methodId,upiId:r.upiId,status:r.status,decidedAt:r.decidedAt,note:r.note};
  }).reverse();

  const payments=lic_rows_(LIC.PAYMENTS).rows.map(function(r){
    return{paymentId:r.paymentId,approvedAt:r.approvedAt,appId:r.appId,name:r.name,phone:r.phone,planName:r.planName,amount:lic_num_(r.amount,0),days:lic_num_(r.days,0),utr:r.utr,methodId:r.methodId,upiId:r.upiId,newExpiry:r.newExpiry};
  }).reverse();

  const log=lic_rows_(LIC.LOG).rows.slice(-30).reverse().map(function(r){return{at:r.at,action:r.action,detail:r.detail};});

  const summary={trial:0,active:0,grace:0,expired:0,blocked:0};
  licenses.forEach(function(l){summary[l.state]=(summary[l.state]||0)+1;});

  return{
    success:true,
    summary:summary,
    settings:settings,
    licenses:licenses,
    methods:methods,
    plans:plans,
    requests:requests,
    payments:payments,
    log:log
  };
}

function lic_methodLabel_(methods,id){
  const m=methods.filter(function(x){return x.methodId===id;})[0];
  return m?(m.label+" ("+(m.upiId||m.link)+")"):id;
}

function adminLicenseAction_(p){
  const bad=lic_checkKey_(p.key);
  if(bad)return bad;

  const op=String(p.op||"");

  const result=withLock_(function(){
    let appIdTouched="";

    if(op==="methodSave"){
      const sheet=lic_getSheet_(LIC.METHODS);
      const type=clean_(p.type)==="LINK"?"LINK":"UPI";
      const label=clean_(p.label).slice(0,60);
      const upiId=clean_(p.upiId).slice(0,80);
      const link=clean_(p.link).slice(0,500);
      const payee=clean_(p.payeeName).slice(0,60);
      if(!label)throw new Error("Please give the method a name.");
      if(type==="UPI"&&!/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(upiId))throw new Error("Enter a valid UPI ID, like name@bank.");
      if(type==="LINK"&&!/^https?:\/\//i.test(link))throw new Error("Enter a payment link that starts with https://");

      if(p.methodId){
        const rows=lic_rows_(LIC.METHODS).rows;
        const m=rows.filter(function(x){return x.methodId===p.methodId;})[0];
        if(!m)throw new Error("Payment method not found.");
        lic_setCell_(sheet,m._row,LIC.METHODS,"label",label);
        lic_setCell_(sheet,m._row,LIC.METHODS,"type",type);
        lic_setCell_(sheet,m._row,LIC.METHODS,"upiId",upiId);
        lic_setCell_(sheet,m._row,LIC.METHODS,"payeeName",payee);
        lic_setCell_(sheet,m._row,LIC.METHODS,"link",link);
        lic_log_("method-edit",label+" ("+(upiId||link)+")");
      }else{
        const first=lic_rows_(LIC.METHODS).rows.length===0;
        lic_append_(sheet,[[lic_id_("pm"),label,type,upiId,payee,link,first?"true":"false","false",new Date().toISOString()]]);
        lic_log_("method-add",label+" ("+(upiId||link)+")");
      }
    }

    else if(op==="methodSetActive"){
      const sheet=lic_getSheet_(LIC.METHODS);
      const rows=lic_rows_(LIC.METHODS).rows;
      const target=rows.filter(function(x){return x.methodId===p.methodId;})[0];
      if(!target)throw new Error("Payment method not found.");
      if(lic_bool_(target.hidden))throw new Error("Unhide this method before making it active.");
      const was=rows.filter(function(x){return lic_bool_(x.active);})[0];
      rows.forEach(function(x){
        lic_setCell_(sheet,x._row,LIC.METHODS,"active",x.methodId===target.methodId?"true":"false");
      });
      lic_log_("active-method-changed","From "+(was?was.label+" ("+(was.upiId||was.link)+")":"none")+" to "+target.label+" ("+(target.upiId||target.link)+")");
    }

    else if(op==="methodHide"){
      const sheet=lic_getSheet_(LIC.METHODS);
      const m=lic_rows_(LIC.METHODS).rows.filter(function(x){return x.methodId===p.methodId;})[0];
      if(!m)throw new Error("Payment method not found.");
      const hide=!!p.hidden;
      if(hide&&lic_bool_(m.active))throw new Error("This method is active. Set another one active first.");
      lic_setCell_(sheet,m._row,LIC.METHODS,"hidden",hide?"true":"false");
      lic_log_(hide?"method-hidden":"method-shown",m.label);
    }

    else if(op==="methodRemove"){
      const sheet=lic_getSheet_(LIC.METHODS);
      const m=lic_rows_(LIC.METHODS).rows.filter(function(x){return x.methodId===p.methodId;})[0];
      if(!m)throw new Error("Payment method not found.");
      if(lic_bool_(m.active))throw new Error("This method is active. Set another one active first.");
      const used=lic_rows_(LIC.PAYMENTS).rows.some(function(x){return x.methodId===m.methodId;});
      if(used)throw new Error("This method has payments on record. Hide it instead of removing it.");
      sheet.deleteRow(m._row);
      lic_log_("method-removed",m.label);
    }

    else if(op==="planSave"){
      const sheet=lic_getSheet_(LIC.PLANS);
      const name=clean_(p.name).slice(0,40);
      const days=Math.round(lic_num_(p.days,0));
      const price=lic_num_(p.price,0);
      if(!name)throw new Error("Please give the plan a name.");
      if(days<1||days>3650)throw new Error("Days must be between 1 and 3650.");
      if(price<1)throw new Error("Price must be at least 1.");
      const badge=clean_(p.badge).slice(0,24);
      const active=p.active===false?"false":"true";

      if(p.planId){
        const pl=lic_rows_(LIC.PLANS).rows.filter(function(x){return x.planId===p.planId;})[0];
        if(!pl)throw new Error("Plan not found.");
        lic_setCell_(sheet,pl._row,LIC.PLANS,"name",name);
        lic_setCell_(sheet,pl._row,LIC.PLANS,"days",days);
        lic_setCell_(sheet,pl._row,LIC.PLANS,"price",price);
        lic_setCell_(sheet,pl._row,LIC.PLANS,"badge",badge);
        lic_setCell_(sheet,pl._row,LIC.PLANS,"active",active);
        lic_log_("plan-edit",name+": "+days+" days, Rs "+price+" (was Rs "+pl.price+")");
      }else{
        lic_append_(sheet,[[lic_id_("pl"),name,days,price,badge,active]]);
        lic_log_("plan-add",name+": "+days+" days, Rs "+price);
      }
    }

    else if(op==="settingsSave"){
      const sheet=lic_getSheet_(LIC.SETTINGS);
      const allowed=["trialDays","graceDays","reminderDays","whatsapp","supportText"];
      const rows=lic_rows_(LIC.SETTINGS).rows;
      const incoming=p.settings||{};
      allowed.forEach(function(k){
        if(incoming[k]===undefined)return;
        let v=clean_(incoming[k]);
        if(k==="whatsapp")v=v.replace(/\D/g,"");
        if(k==="trialDays"||k==="graceDays"||k==="reminderDays"){
          const n=Math.round(lic_num_(v,-1));
          if(n<0||n>3650)throw new Error("Day counts must be between 0 and 3650.");
          v=String(n);
        }
        const row=rows.filter(function(r){return r.key===k;})[0];
        if(row)lic_setCell_(sheet,row._row,LIC.SETTINGS,"value",v);
        else lic_append_(sheet,[[k,v]]);
      });
      lic_log_("settings-saved","");
    }

    else if(op==="approve"||op==="reject"){
      const reqs=lic_rows_(LIC.REQUESTS);
      const r=reqs.rows.filter(function(x){return x.requestId===p.requestId;})[0];
      if(!r)throw new Error("Request not found.");
      if(r.status!=="Pending")throw new Error("This request was already "+r.status.toLowerCase()+".");
      appIdTouched=r.appId;

      if(op==="reject"){
        lic_setCell_(reqs.sheet,r._row,LIC.REQUESTS,"status","Rejected");
        lic_setCell_(reqs.sheet,r._row,LIC.REQUESTS,"decidedAt",new Date().toISOString());
        lic_setCell_(reqs.sheet,r._row,LIC.REQUESTS,"note",clean_(p.note).slice(0,200));
        lic_log_("request-rejected",r.name+" UTR "+r.utr);
      }else{
        const rec=lic_ensure_(r.appId);
        const sheet=lic_getSheet_(LIC.LICENSES);
        const days=lic_num_(r.days,30);
        const base=Math.max(Date.parse(rec.expiresAt)||0,Date.now());
        const newExpiry=new Date(base+days*LIC.DAY).toISOString();
        lic_setCell_(sheet,rec._row,LIC.LICENSES,"expiresAt",newExpiry);
        lic_setCell_(sheet,rec._row,LIC.LICENSES,"paid","true");
        if(!rec.phone&&r.phone)lic_setCell_(sheet,rec._row,LIC.LICENSES,"phone",r.phone);

        lic_setCell_(reqs.sheet,r._row,LIC.REQUESTS,"status","Approved");
        lic_setCell_(reqs.sheet,r._row,LIC.REQUESTS,"decidedAt",new Date().toISOString());

        lic_append_(lic_getSheet_(LIC.PAYMENTS),[[
          lic_id_("pay"),new Date().toISOString(),r.requestId,r.appId,r.name,r.phone,
          r.planId,r.planName,r.amount,r.days,r.utr,r.methodId,r.upiId,newExpiry
        ]]);
        lic_log_("request-approved",r.name+" Rs "+r.amount+" UTR "+r.utr+" until "+newExpiry.slice(0,10));
      }
    }

    else if(op==="extend"||op==="block"||op==="unblock"){
      const appId=clean_(p.appId);
      if(!appId)throw new Error("App ID is required.");
      appIdTouched=appId;
      const rec=lic_ensure_(appId);
      const sheet=lic_getSheet_(LIC.LICENSES);

      if(op==="extend"){
        const days=Math.round(lic_num_(p.days,0));
        if(days<1||days>3650)throw new Error("Days must be between 1 and 3650.");
        const base=Math.max(Date.parse(rec.expiresAt)||0,Date.now());
        const newExpiry=new Date(base+days*LIC.DAY).toISOString();
        lic_setCell_(sheet,rec._row,LIC.LICENSES,"expiresAt",newExpiry);
        lic_log_("extended",appId.slice(0,8)+" +"+days+" days until "+newExpiry.slice(0,10));
      }else{
        lic_setCell_(sheet,rec._row,LIC.LICENSES,"blocked",op==="block"?"true":"false");
        lic_log_(op,appId.slice(0,8));
      }
    }

    else{
      throw new Error("Unknown licence action.");
    }

    lic_invalidate_(appIdTouched);
    const c=CacheService.getScriptCache();
    if(appIdTouched)c.remove("lic:pend:"+appIdTouched);
    return{success:true};
  });

  return result;
}


/* ---------- card visibility for viewers ---------- */

function lic_cardOwner_(guid){
  const cache=CacheService.getScriptCache();
  const key="lic:own:"+guid;
  const hit=cache.get(key);
  if(hit!==null&&hit!==undefined)return hit==="-"?"":hit;

  const values=getOwnerSheet_().getDataRange().getValues();
  const gi=OWNER_HEADERS.indexOf("guid");
  const ai=OWNER_HEADERS.indexOf("appId");
  let appId="";
  for(let i=1;i<values.length;i++){
    if(clean_(values[i][gi])===guid){appId=clean_(values[i][ai]);break;}
  }
  cache.put(key,appId||"-",21600);
  return appId;
}

/* returns null when the card may be shown, or a response when it is inactive */
function lic_cardGate_(guid,out){
  if(!PropertiesService.getScriptProperties().getProperty(LIC.PROP_ID))return null;
  let appId="";
  try{
    appId=lic_cardOwner_(guid);
    if(!appId)return null;
    const st=lic_status_(appId,false);
    /* grace period: the card is still shown, but with the plain white (blank) template */
    if(out&&st.state==="grace"){
      out.blank=true;
      out.graceEndsAt=st.graceEndsAt||"";
    }
    if(st.cardsVisible)return null;
  }catch(e){
    return null; /* never hide a card because the licence sheet had a hiccup */
  }
  return{success:false,status:403,inactive:true,error:"This card is currently inactive."};
}
