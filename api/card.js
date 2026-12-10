/*
  /card/?guid=...   (see vercel.json)

  Sends the normal card page, with Open Graph tags added to <head> so that
  WhatsApp, Telegram, iMessage, LinkedIn, Facebook ... show a rich preview:
    title        Name | Digital Visiting Card
    description  Designation (or institute)
    image        a picture of the card front (made by /api/og)
  People opening the link in a browser get exactly the same page as before.
*/
const fs=require("fs");
const path=require("path");
const {originOf,guidOf,fetchCard,esc}=require("./_shared");

const TEMPLATE_PATHS=[
  path.join(process.cwd(),"public","card","index.html"),
  path.join(__dirname,"..","public","card","index.html")
];

function readTemplate(){
  for(const p of TEMPLATE_PATHS){
    try{return fs.readFileSync(p,"utf8");}catch(e){}
  }
  return null;
}

module.exports=async function handler(req,res){
  const origin=originOf(req);
  const guid=guidOf(req);
  let html=readTemplate();

  if(!html){
    res.statusCode=302;
    res.setHeader("Location","/card/index.html"+(guid?"?guid="+guid:""));
    res.end();
    return;
  }

  let title="Digital Visiting Card";
  let desc="Create, share and save digital visiting cards.";
  let image=origin+"/icons/icon-512.png";
  let imgW=512,imgH=512;
  let url=origin+"/card/";
  let record=null;

  if(guid){
    record=await fetchCard(guid,6000);
    url=origin+"/card/?guid="+encodeURIComponent(guid);
  }

  if(record&&record.name){
    const v=encodeURIComponent(record.updatedAt||record.createdAt||"1");

    title=String(record.name).trim()+" | Digital Visiting Card";
    desc=String(record.title||record.instituteName||"Open this digital visiting card").trim();
    image=origin+"/api/og?guid="+encodeURIComponent(guid)+"&v="+v+"&r=2"+(record._blank?"&b=1":"");
    imgW=1200;
    imgH=630;
  }

  const tags=[
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Digital Visiting Card">',
    '<meta property="og:title" content="'+esc(title)+'">',
    '<meta property="og:description" content="'+esc(desc)+'">',
    '<meta property="og:url" content="'+esc(url)+'">',
    '<meta property="og:image" content="'+esc(image)+'">',
    '<meta property="og:image:width" content="'+imgW+'">',
    '<meta property="og:image:height" content="'+imgH+'">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="'+esc(title)+'">',
    '<meta name="twitter:description" content="'+esc(desc)+'">',
    '<meta name="twitter:image" content="'+esc(image)+'">',
    '<meta name="description" content="'+esc(desc)+'">'
  ].join("\n");

  html=html.replace(/<title>[^<]*<\/title>/i,"<title>"+esc(title)+"</title>\n"+tags);

  res.statusCode=200;
  res.setHeader("Content-Type","text/html; charset=utf-8");
  /* the page itself loads fresh data; the tags may be a minute old */
  res.setHeader("Cache-Control","public, max-age=0, s-maxage=60, stale-while-revalidate=600");
  res.end(html);
};
