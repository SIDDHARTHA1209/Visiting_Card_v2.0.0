/*
  /api/og?guid=...&v=...

  Returns a 1200x630 picture of the FRONT of the card. It opens the real card
  page in a headless browser (card/?shot=1) and takes a screenshot, so the
  picture always looks exactly like the card on screen, in every design.

  If anything goes wrong it redirects to the app icon, so a link preview
  is never broken.
*/
const {originOf,guidOf}=require("./_shared");

async function launch(){
  const puppeteer=require("puppeteer-core");

  /* local testing: point CHROME_PATH at any Chrome */
  if(process.env.CHROME_PATH){
    return puppeteer.launch({
      executablePath:process.env.CHROME_PATH,
      args:["--no-sandbox","--disable-setuid-sandbox"].concat(JSON.parse(process.env.CHROME_ARGS||"[]")),
      headless:true
    });
  }

  const chromium=require("@sparticuz/chromium");

  return puppeteer.launch({
    args:chromium.args,
    executablePath:await chromium.executablePath(),
    headless:"shell"
  });
}

function fallback(res,origin){
  res.statusCode=302;
  res.setHeader("Location",origin+"/icons/icon-512.png");
  res.setHeader("Cache-Control","public, max-age=0, s-maxage=30");
  res.end();
}

module.exports=async function handler(req,res){
  const origin=originOf(req);
  const guid=guidOf(req);

  if(!guid)return fallback(res,origin);

  let browser=null;

  try{
    browser=await launch();

    const page=await browser.newPage();

    if(process.env.OG_DEBUG)page.on("console",m=>console.log("page:",m.text()));

    await page.setViewport({width:1200,height:630,deviceScaleFactor:1});
    await page.goto(
      origin+"/card/index.html?shot=1&guid="+encodeURIComponent(guid),
      {waitUntil:"domcontentloaded",timeout:15000}
    );
    await page.waitForFunction("window.__shotReady===true||window.__shotFailed===true",{timeout:15000});

    if(await page.evaluate("window.__shotFailed===true"))throw new Error("card not available");

    const jpg=await page.screenshot({type:"jpeg",quality:88});

    res.statusCode=200;
    res.setHeader("Content-Type","image/jpeg");
    /* the URL carries ?v=<last edit>, so it can be cached for a long time */
    res.setHeader("Cache-Control","public, max-age=3600, s-maxage=31536000, stale-while-revalidate=86400");
    res.end(jpg);
  }catch(e){
    console.error("og image failed:",e&&e.message);
    fallback(res,origin);
  }finally{
    if(browser){
      try{await browser.close();}catch(e){}
    }
  }
};
