// A read-only model viewer. Never mount a planning mesh in the playable scene.
export function installAnlanPreview({T,renderer,anchor,create,before,after}){
  const make=(tag,text,style)=>{
    const n=document.createElement(tag);
    if(text)n.textContent=text;
    if(style)n.style.cssText=style;
    if(tag==='button')n.type='button';
    return n;
  };
  const enter=make('button','安澜府 · 规划外观');
  enter.id='anlan-plan-open';enter.setAttribute('aria-haspopup','dialog');
  anchor.after(enter);
  let current;
  enter.onclick=()=>{
    if(current||!before())return;
    const dialog=make('dialog','','padding:0;width:min(96vw,960px);max-width:96vw;max-height:94dvh;border:none;border-radius:14px;background:#102b30;color:#f5fcf7;font:14px/1.45 system-ui');
    dialog.id='anlan-plan';dialog.setAttribute('aria-labelledby','anlan-plan-title');
    dialog.setAttribute('aria-describedby','anlan-plan-description');
    const bar=make('div','','display:flex;align-items:center;gap:6px;padding:10px 12px;flex-wrap:wrap');
    const title=make('strong','皖投·安澜府','margin-right:auto;font-size:17px');
    title.id='anlan-plan-title';
    const close=make('button','关闭'),views=[make('button','规划全景'),make('button','南排近看')];
    bar.append(title,...views,close);close.autofocus=true;
    const canvas=make('canvas','','display:block;width:100%;height:auto;max-height:max(132px,calc(94dvh - 128px));object-fit:contain;background:#dce6e4');
    canvas.width=960;canvas.height=600;
    const note=make('p','','margin:0;padding:10px 14px;color:#cde5de');
    note.id='anlan-plan-description';
    dialog.append(bar,canvas,note);
    const style='min-height:40px;padding:6px 11px;border-radius:8px;border:1px solid #7faaa5;font:inherit;cursor:pointer;';
    close.style.cssText=style+'color:white;background:#29484c';
    const {width:w,height:h}=canvas;
    let model,target,scene,camera,ctx,image,bytes,row,shown=-1;
    function release(){
      if(!scene)return;
      try{model?.dispose();}finally{
        target?.dispose();scene.clear();
        scene=model=target=camera=ctx=image=bytes=row=null;
      }
    }
    function finish(){
      if(current!==dialog)return;
      current=null;
      try{release();}finally{
        dialog.remove();after();
      }
    }
    dialog.onclose=finish;
    close.onclick=()=>dialog.close();
    function draw(i){
      if(!dialog.open||shown===i)return;
      try{
        if(!scene){
          scene=new T.Scene();scene.background=new T.Color(0xdce6e4);
          const key=new T.DirectionalLight(0xfff3e1,1.85);
          key.position.set(-3,6,4);
          scene.add(key,new T.HemisphereLight(0xf0f8ff,0xc4af96,1.72));
          camera=new T.PerspectiveCamera(32,w/h,.8,960);
          model=create(scene,()=>0);
          if(typeof model?.dispose!=='function')throw Error('Missing plan disposer');
          target=new T.RenderTarget(w,h);
          // Use this game's display-encoded target path, not the linear mirror pass.
          target.mzDisplay=true;
          ctx=canvas.getContext('2d',{alpha:false});
          image=ctx.createImageData(w,h);bytes=new Uint8Array(image.data.buffer);row=new Uint8Array(w*4);
        }
        model.overview?.(i===0);
        if(i===0){camera.position.set(990,480,292);camera.lookAt(990,14,116);}
        else{camera.position.set(958,54,356);camera.lookAt(930,24,156);}
        // This click runs outside the frame loop. Do not interrupt another render pass.
        if(renderer.getRenderTarget()||renderer.getContext().isContextLost())throw Error('Renderer unavailable');
        bytes.fill(0);
        try{
          renderer.setRenderTarget(target);
          renderer.render(scene,camera);
          renderer.readRenderTargetPixels(target,0,0,w,h,bytes);
        }finally{renderer.setRenderTarget(null);}
        if(!bytes[3])throw Error('Empty plan frame');
        for(let a=0,b=(h-1)*row.length;a<b;a+=row.length,b-=row.length){
          row.set(bytes.subarray(a,a+row.length));bytes.copyWithin(a,b,b+row.length);bytes.set(row,b);
        }
        ctx.putImageData(image,0,0);
        note.textContent='依据公开效果图拟合 15 栋住宅，非交付实景。'+(model.overview?(i?'近看聚焦住宅，暂不展示南侧商业。':'全景含南侧商业示意。'):'')+'仅供查看，不影响街区。';
        canvas.setAttribute('aria-label',i?'规划住宅南排外立面近看':'规划住宅 15 栋，按图示从北向南为 3、4、1、4、3 栋');
        views.forEach((v,j)=>{
          v.style.cssText=style+(j===i?'color:#112e2a;background:#a9e5ce':'color:white;background:transparent');
          v.setAttribute('aria-pressed',String(i===j));
        });
        shown=i;
      }catch{
        // Keep the close button operational even if this GPU cannot read the preview.
        canvas.remove();views.forEach(v=>v.remove());
        note.textContent='暂时无法显示三维沙盘。规划示意共 15 栋，并非交付实景。请关闭后重试。';
        release();close.focus();
      }
    }
    views.forEach((v,i)=>v.onclick=()=>draw(i));
    current=dialog;document.body.append(dialog);
    try{dialog.showModal();}catch{finish();return;}
    draw(0);
  };
  return {get open(){return !!current?.open;},close(){current?.close();}};
}
