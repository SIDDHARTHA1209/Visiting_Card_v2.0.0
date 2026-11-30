/*
  Profile photo adjuster (photo-crop.js)

  DVCCrop.open(bitmap, {onDone(canvas), onCancel()})
  The person drags the photo to move it and uses the slider, pinch or
  mouse wheel to zoom. The circle shows exactly what will be kept.
*/
(function(){
  "use strict";

  var OUT=720;          /* saved photo is OUT x OUT pixels */
  var MAX_ZOOM=4;
  var root=null,layerId=0;

  function $(s,r){return (r||document).querySelector(s);}

  function addStyles(){
    if($("#dvccStyle"))return;
    var st=document.createElement("style");
    st.id="dvccStyle";
    st.textContent=
".dvcc-ov{position:fixed;inset:0;z-index:9600;background:rgba(8,10,16,.78);display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}"+
".dvcc-box{width:100%;max-width:400px;background:#171a22;color:#eef1ff;border:1px solid #2a2e38;border-radius:22px;padding:16px 16px 18px;box-shadow:0 20px 60px rgba(0,0,0,.55)}"+
".dvcc-box h3{margin:0 0 2px;font-size:18px}"+
".dvcc-box p{margin:0 0 12px;color:#9aa6d1;font-size:13px}"+
".dvcc-stage{position:relative;margin:0 auto;border-radius:16px;overflow:hidden;background:#0b0d12;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}"+
".dvcc-stage:active{cursor:grabbing}"+
".dvcc-stage img{position:absolute;left:0;top:0;max-width:none;transform-origin:0 0;pointer-events:none;-webkit-user-drag:none}"+
".dvcc-mask{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle closest-side at center,transparent calc(100% - 1px),rgba(8,10,16,.72) 100%)}"+
".dvcc-ring{position:absolute;inset:0;pointer-events:none;border-radius:50%;box-shadow:0 0 0 2px rgba(255,255,255,.85) inset}"+
".dvcc-zoom{display:flex;align-items:center;gap:10px;margin:14px 4px 0}"+
".dvcc-zoom span{font-size:18px;color:#9aa6d1;width:20px;text-align:center}"+
".dvcc-zoom input{flex:1;accent-color:#2dd4a7}"+
".dvcc-row{display:flex;gap:10px;margin-top:16px}"+
".dvcc-row button{flex:1;border:0;border-radius:13px;padding:13px;font:700 15px system-ui,sans-serif;cursor:pointer;background:#262b38;color:#eef1ff}"+
".dvcc-row button.go{background:#0f7a6e;color:#fff}"+
".adjust-photo{margin-top:8px;border:1px solid #cfc9bb;background:#fff;color:#0f766e;border-radius:999px;padding:7px 14px;font:700 13px system-ui,sans-serif;cursor:pointer}"+
".adjust-photo.hidden{display:none}";
    document.head.appendChild(st);
  }

  function close(done){
    if(root){root.remove();root=null;}
    document.documentElement.style.overflow="";
    if(layerId){
      var id=layerId;layerId=0;
      if(window.DVC&&DVC.popLayer&&done!=="back")DVC.popLayer(id);
    }
  }

  function open(bitmap,opts){
    opts=opts||{};
    addStyles();
    if(root)close();

    var V=Math.min(320,Math.max(220,window.innerWidth-76));
    var w=bitmap.width,h=bitmap.height;
    var minScale=V/Math.min(w,h);   /* the photo always covers the circle */
    var scale=minScale,x=(V-w*scale)/2,y=(V-h*scale)/2;

    /* object URL / canvas copy so the <img> can show the bitmap */
    var c=document.createElement("canvas");
    c.width=w;c.height=h;
    c.getContext("2d").drawImage(bitmap,0,0);
    var src=c.toDataURL("image/jpeg",0.92);

    root=document.createElement("div");
    root.className="dvcc-ov";
    root.setAttribute("role","dialog");
    root.setAttribute("aria-modal","true");
    root.innerHTML=
      "<div class=\"dvcc-box\">"+
      "<h3>Adjust profile photo</h3>"+
      "<p>Drag to move. Use the slider or pinch to zoom.</p>"+
      "<div class=\"dvcc-stage\" style=\"width:"+V+"px;height:"+V+"px\">"+
        "<img alt=\"\" draggable=\"false\" src=\""+src+"\">"+
        "<div class=\"dvcc-mask\"></div><div class=\"dvcc-ring\"></div>"+
      "</div>"+
      "<div class=\"dvcc-zoom\"><span>−</span><input type=\"range\" min=\"1\" max=\""+MAX_ZOOM+"\" step=\"0.01\" value=\"1\" aria-label=\"Zoom\"><span>+</span></div>"+
      "<div class=\"dvcc-row\"><button type=\"button\" class=\"cancel\">Cancel</button><button type=\"button\" class=\"go\">Use photo</button></div>"+
      "</div>";
    document.body.appendChild(root);
    document.documentElement.style.overflow="hidden";

    var stage=$(".dvcc-stage",root),img=$("img",root),range=$("input",root);
    img.style.width=w+"px";img.style.height=h+"px";

    function clamp(){
      var sw=w*scale,sh=h*scale;
      x=Math.min(0,Math.max(V-sw,x));
      y=Math.min(0,Math.max(V-sh,y));
    }
    function paint(){
      clamp();
      img.style.transform="translate("+x+"px,"+y+"px) scale("+scale+")";
      range.value=scale/minScale;
    }
    /* zoom around a point of the stage so it stays under the finger */
    function zoomTo(z,cx,cy){
      z=Math.min(MAX_ZOOM,Math.max(1,z));
      var ns=minScale*z;
      var ix=(cx-x)/scale,iy=(cy-y)/scale;
      scale=ns;
      x=cx-ix*scale;
      y=cy-iy*scale;
      paint();
    }
    paint();

    var pts={},startDist=0,startZoom=1;
    function dist(){
      var k=Object.keys(pts);
      if(k.length<2)return 0;
      var a=pts[k[0]],b=pts[k[1]];
      return Math.hypot(a.x-b.x,a.y-b.y);
    }
    stage.addEventListener("pointerdown",function(e){
      stage.setPointerCapture(e.pointerId);
      pts[e.pointerId]={x:e.clientX,y:e.clientY};
      if(Object.keys(pts).length===2){startDist=dist();startZoom=scale/minScale;}
    });
    stage.addEventListener("pointermove",function(e){
      var p=pts[e.pointerId];
      if(!p)return;
      var n=Object.keys(pts).length;
      if(n===1){
        x+=e.clientX-p.x;
        y+=e.clientY-p.y;
        p.x=e.clientX;p.y=e.clientY;
        paint();
      }else{
        p.x=e.clientX;p.y=e.clientY;
        var d=dist();
        if(startDist>0)zoomTo(startZoom*d/startDist,V/2,V/2);
      }
    });
    function up(e){delete pts[e.pointerId];startDist=0;}
    stage.addEventListener("pointerup",up);
    stage.addEventListener("pointercancel",up);
    stage.addEventListener("wheel",function(e){
      e.preventDefault();
      var r=stage.getBoundingClientRect();
      zoomTo(scale/minScale*(e.deltaY<0?1.08:0.926),e.clientX-r.left,e.clientY-r.top);
    },{passive:false});
    range.addEventListener("input",function(){zoomTo(parseFloat(range.value),V/2,V/2);});

    if(window.DVC&&DVC.pushLayer){
      layerId=DVC.pushLayer(function(){
        layerId=0;close("back");
        if(opts.onCancel)opts.onCancel();
      });
    }

    $(".cancel",root).onclick=function(){
      close();
      if(opts.onCancel)opts.onCancel();
    };
    $(".go",root).onclick=function(){
      var out=document.createElement("canvas");
      out.width=OUT;out.height=OUT;
      var ctx=out.getContext("2d");
      ctx.fillStyle="#ffffff";
      ctx.fillRect(0,0,OUT,OUT);
      var k=OUT/V;
      ctx.drawImage(bitmap,x*k,y*k,w*scale*k,h*scale*k);
      close();
      if(opts.onDone)opts.onDone(out);
    };
  }

  window.DVCCrop={open:open};
})();
