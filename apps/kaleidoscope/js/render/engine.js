"use strict";

        /* 選択式ハイブリッド描画エンジン。形状・物理・設定は既存処理を共用。 */
        var RENDER_ENGINE_KEY="mangekyo-koubou:render-engine:v1";
        var ENGINE_NAMES={canvas2d:"Canvas 2D",webgl2:"WebGL 2",webgpu:"WebGPU"};
        var renderEngineRequested="canvas2d",renderEngineActive="canvas2d",gpuBackend=null,gpuGeneration=0,gpuSectorSource=null,gpuRetry=false;
        function validEngine(v){return Object.prototype.hasOwnProperty.call(ENGINE_NAMES,v);}
        function engineDirty(){if(typeof frameDirty!=="undefined")frameDirty=true;if(typeof frameFailed!=="undefined"&&frameFailed){frameFailed=false;if(typeof refreshStatus==="function")refreshStatus();}if(typeof resetOpticFPS==="function")resetOpticFPS(false);if(typeof expResetFPS==="function")expResetFPS();}
        function engineUI(message){
          document.querySelectorAll("[data-render-engine]").forEach(function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-render-engine")===renderEngineRequested));});
          document.getElementById("engineVal").textContent=ENGINE_NAMES[renderEngineActive];
          document.getElementById("engineStatus").textContent=message||(renderEngineActive==="canvas2d"?"使用中：Canvas 2D（従来描画）":"使用中："+ENGINE_NAMES[renderEngineActive]+"（鏡像展開・ブルーム明部抽出をGPU処理）");
          if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();
        }
        function releaseGPU(){var prior=gpuBackend;gpuBackend=null;gpuSectorSource=null;renderEngineActive="canvas2d";if(prior)try{prior.dispose();}catch(e){}}
        function engineFallback(generation,reason){if(generation!==gpuGeneration)return;if(gpuBackend)gpuRetry=true;gpuGeneration++;releaseGPU();engineDirty();engineUI(ENGINE_NAMES[renderEngineRequested]+"を使用できないため Canvas 2D で描画中。再選択で再試行できます。"+(reason?"（"+reason+"）":""));}
        function selectRenderEngine(value,save){
          if(!validEngine(value))return Promise.resolve(false);
          var generation=++gpuGeneration;releaseGPU();gpuRetry=false;renderEngineRequested=value;engineDirty();
          var saved=true;if(save)try{localStorage.setItem(RENDER_ENGINE_KEY,value);}catch(e){saved=false;}
          if(value==="canvas2d"){engineUI(saved?"":"端末に保存できませんでした。Canvas 2D で描画中。");return Promise.resolve(true);}
          engineUI(ENGINE_NAMES[value]+" 初期化中（その間はCanvas 2D）");
          function ready(backend){if(generation!==gpuGeneration){if(backend)try{backend.dispose();}catch(e){}return false;}if(!backend){engineFallback(generation,"非対応");return false;}gpuBackend=backend;renderEngineActive=value;engineDirty();engineUI(saved?"":"端末に保存できませんでした。"+ENGINE_NAMES[value]+" で描画中。");return true;}
          function fail(e){engineFallback(generation,e&&e.message?String(e.message).slice(0,100):"初期化失敗");return false;}
          try{if(value==="webgl2")return Promise.resolve(ready(createGLBackend(generation)));return createGPUBackend(generation).then(ready).catch(fail);}catch(e){return Promise.resolve(fail(e));}
        }
        function initRenderEngine(){
          var value;try{value=localStorage.getItem(RENDER_ENGINE_KEY);}catch(e){}
          document.querySelectorAll("[data-render-engine]").forEach(function(b){b.addEventListener("click",function(){selectRenderEngine(b.getAttribute("data-render-engine"),true);});});
          selectRenderEngine(validEngine(value)?value:"canvas2d",false);
        }
        var ENGINE_GLSL_VERTEX="#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.0-1.0,0.0,1.0);}";
        var ENGINE_GLSL_FRAGMENT="#version 300 es\nprecision highp float;\nuniform sampler2D imageTex;\nuniform vec4 params;\nout vec4 outColor;\nvoid main(){\n vec2 uv=vec2(gl_FragCoord.x/params.z,1.0-gl_FragCoord.y/params.w);\n if(params.x>0.5){vec4 v=texture(imageTex,uv);vec3 rgb=v.rgb/max(v.a,0.00001);float e=0.65*max(max(rgb.r,rgb.g),rgb.b)+0.35*dot(rgb,vec3(0.2126,0.7152,0.0722));outColor=v*smoothstep(110.0/255.0,220.0/255.0,e);return;}\n vec2 p=uv*2.0-1.0;float r=length(p);float a=r>0.000001?atan(p.y,p.x):0.0;\n float seg=6.283185307179586/params.y;float i=floor(a/seg+0.5);float t=a-i*seg;\n if(mod(params.y,2.0)<0.5&&mod(i,2.0)>0.5)t=-t;\n vec2 q=vec2(cos(t),sin(t))*r*0.5+0.5;\n float edge=1.0-smoothstep(1.0-1.0/params.z,1.0+1.0/params.z,r);\n outColor=texture(imageTex,q)*edge;\n}";
        var ENGINE_WGSL="struct Params { value: vec4f, }\n@group(0) @binding(0) var imageTex: texture_2d<f32>;\n@group(0) @binding(1) var imageSampler: sampler;\n@group(0) @binding(2) var<uniform> params: Params;\n@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {\n let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return vec4f(p*2.0-1.0,0.0,1.0);\n}\n@fragment fn fs(@builtin(position) pos:vec4f)->@location(0) vec4f {\n let u=params.value;let uv=pos.xy/u.zw;\n if(u.x>0.5){let v=textureSampleLevel(imageTex,imageSampler,uv,0.0);let rgb=v.rgb/max(v.a,0.00001);let e=0.65*max(max(rgb.r,rgb.g),rgb.b)+0.35*dot(rgb,vec3f(0.2126,0.7152,0.0722));return v*smoothstep(110.0/255.0,220.0/255.0,e);}\n let p=uv*2.0-1.0;let r=length(p);var a=0.0;if(r>0.000001){a=atan2(p.y,p.x);}\n let seg=6.283185307179586/u.y;let i=floor(a/seg+0.5);var t=a-i*seg;\n if(u.y-2.0*floor(u.y/2.0)<0.5&&i-2.0*floor(i/2.0)>0.5){t=-t;}\n let q=vec2f(cos(t),sin(t))*r*0.5+0.5;let edge=1.0-smoothstep(1.0-1.0/u.z,1.0+1.0/u.z,r);\n return textureSampleLevel(imageTex,imageSampler,q,0.0)*edge;\n}";
        // 起動時の実画素テスト。コンテキストが作れるだけでは対応済みと見なさない。
        function gpuSmokeTest(backend){
          var source=document.createElement("canvas"),dest=document.createElement("canvas");source.width=source.height=dest.width=dest.height=32;
          var c=source.getContext("2d"),d=dest.getContext("2d",{willReadFrequently:true});if(!c||!d)throw Error("canvas test unavailable");
          c.fillStyle="#ff0000";c.fillRect(23,13,5,3);c.fillStyle="#00ff00";c.fillRect(23,17,5,3);
          c.fillStyle="#222222";c.fillRect(1,1,4,4);c.fillStyle="#ffffff";c.fillRect(6,1,4,4);
          function pixel(x,y){return d.getImageData(x,y,1,1).data;}
          d.drawImage(backend.draw(source,0,4),0,0);
          var red=pixel(25,14),green=pixel(25,18),mirrored=pixel(14,25);
          if(red[0]<220||red[1]>30||green[1]<220||green[0]>30||mirrored[0]<200||mirrored[1]>40)throw Error("鏡像の画素検証失敗");
          d.clearRect(0,0,32,32);d.drawImage(backend.draw(source,1,1),0,0);
          if(pixel(2,2)[3]>4||pixel(7,2)[3]<245)throw Error("明部抽出の画素検証失敗");
          return backend;
        }
        function createGLBackend(generation){
          var target=document.createElement("canvas"),gl=target.getContext("webgl2",{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});
          if(!gl||typeof gl.createShader!=="function")return null;
          var program=null,slots=[{tex:null,w:0,h:0},{tex:null,w:0,h:0}],vao=null,vs=null,fs=null;
          function dispose(){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);if(program)gl.deleteProgram(program);slots.forEach(function(s){if(s.tex)gl.deleteTexture(s.tex);});if(vao)gl.deleteVertexArray(vao);var ext=gl.getExtension("WEBGL_lose_context");if(ext)ext.loseContext();}
          try{
            function compile(type,code){var sh=gl.createShader(type);if(!sh)throw Error("WebGL shader");gl.shaderSource(sh,code);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){var log=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(log||"shader compile");}return sh;}
            vs=compile(gl.VERTEX_SHADER,ENGINE_GLSL_VERTEX);fs=compile(gl.FRAGMENT_SHADER,ENGINE_GLSL_FRAGMENT);program=gl.createProgram();if(!program)throw Error("WebGL program");gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);vs=null;gl.deleteShader(fs);fs=null;if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||"shader link");
            vao=gl.createVertexArray();if(!vao)throw Error("WebGL resources");gl.bindVertexArray(vao);gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.uniform1i(gl.getUniformLocation(program,"imageTex"),0);
            var loc=gl.getUniformLocation(program,"params"),max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
            target.addEventListener("webglcontextlost",function(e){e.preventDefault();engineFallback(generation,"GPUコンテキスト消失");});
            return gpuSmokeTest({max:max,dispose:dispose,draw:function(source,mode,segs){
              var w=source.width,h=source.height;if(!w||!h||w>max||h>max)throw Error("WebGL texture limit");if(gl.isContextLost())throw Error("WebGL context lost");
              if(target.width!==w)target.width=w;if(target.height!==h)target.height=h;gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindVertexArray(vao);var slot=slots[mode>0.5?1:0];
              if(!slot.tex){slot.tex=gl.createTexture();if(!slot.tex)throw Error("WebGL texture");gl.bindTexture(gl.TEXTURE_2D,slot.tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);}else gl.bindTexture(gl.TEXTURE_2D,slot.tex);
              if(slot.w===w&&slot.h===h)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);slot.w=w;slot.h=h;}
              gl.uniform4f(loc,mode,segs,w,h);gl.drawArrays(gl.TRIANGLES,0,3);if(gl.getError()!==gl.NO_ERROR)throw Error("WebGL draw failed");return target;
            }});
          }catch(e){try{dispose();}catch(ignore){}throw e;}
        }
        async function createGPUBackend(generation){
          var gpu=window.navigator&&window.navigator.gpu;if(!gpu)return null;var adapter=await gpu.requestAdapter();if(!adapter||generation!==gpuGeneration)return null;
          var device=await adapter.requestDevice(),target=document.createElement("canvas"),context=null,slots=[{texture:null,w:0,h:0,bind:null},{texture:null,w:0,h:0,bind:null}],uniform=null;
          function dispose(){try{slots.forEach(function(s){if(s.texture)s.texture.destroy();});if(uniform)uniform.destroy();if(context)context.unconfigure();}finally{device.destroy();}}
          try{
            if(generation!==gpuGeneration){dispose();return null;}
            context=target.getContext("webgpu");if(!context)throw Error("WebGPU canvas unavailable");var format=gpu.getPreferredCanvasFormat();context.configure({device:device,format:format,alphaMode:"premultiplied"});
            var shader=device.createShaderModule({code:ENGINE_WGSL}),pipeline=await device.createRenderPipelineAsync({layout:"auto",vertex:{module:shader,entryPoint:"vs"},fragment:{module:shader,entryPoint:"fs",targets:[{format:format}]},primitive:{topology:"triangle-list"}});
            if(generation!==gpuGeneration){dispose();return null;}
            uniform=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});var sampler=device.createSampler({magFilter:"linear",minFilter:"linear"}),max=device.limits.maxTextureDimension2D,params=new Float32Array(4);
            device.lost.then(function(){engineFallback(generation,"GPUデバイス消失");});device.addEventListener("uncapturederror",function(){engineFallback(generation,"GPU描画エラー");});
            return gpuSmokeTest({max:max,dispose:dispose,draw:function(source,mode,segs){
              var w=source.width,h=source.height;if(!w||!h||w>max||h>max)throw Error("WebGPU texture limit");if(target.width!==w)target.width=w;if(target.height!==h)target.height=h;
              var slot=slots[mode>0.5?1:0];if(!slot.texture||slot.w!==w||slot.h!==h){if(slot.texture)slot.texture.destroy();slot.texture=null;slot.texture=device.createTexture({size:[w,h],format:"rgba8unorm",usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});slot.w=w;slot.h=h;slot.bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:slot.texture.createView()},{binding:1,resource:sampler},{binding:2,resource:{buffer:uniform}}]});}
              device.queue.copyExternalImageToTexture({source:source},{texture:slot.texture,premultipliedAlpha:true},[w,h]);params[0]=mode;params[1]=segs;params[2]=w;params[3]=h;device.queue.writeBuffer(uniform,0,params);
              var encoder=device.createCommandEncoder(),pass=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),clearValue:{r:0,g:0,b:0,a:0},loadOp:"clear",storeOp:"store"}]});pass.setPipeline(pipeline);pass.setBindGroup(0,slot.bind);pass.draw(3);pass.end();device.queue.submit([encoder.finish()]);return target;
            }});
          }catch(e){try{dispose();}catch(ignore){}throw e;}
        }
        function gpuPass(source,mode,segs){if(!gpuBackend)return null;try{return gpuBackend.draw(source,mode,segs);}catch(e){engineFallback(gpuGeneration,"描画失敗");return null;}}
        function gpuDrawSector(c,list,overlay,rad,clipRad,segs,alpha){
          if(!gpuBackend)return false;
          try{
            var side=clipRad*2,m=typeof c.getTransform==="function"?c.getTransform():null,d=m?Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d)):renderDensity(side,side),pixels=Math.max(1,Math.min(2828,4096,gpuBackend.max,Math.ceil(side*d)));
            if(!Number.isFinite(pixels))return false;if(!gpuSectorSource)gpuSectorSource=document.createElement("canvas");var source=gpuSectorSource;
            if(source.width!==pixels)source.width=pixels;if(source.height!==pixels)source.height=pixels;var sc=source.getContext("2d");if(!sc)throw Error("sector canvas");
            sc.setTransform(1,0,0,1,0,0);sc.clearRect(0,0,pixels,pixels);sc.save();try{sc.setTransform(pixels/side,0,0,pixels/side,pixels/2,pixels/2);drawPieces(sc,list,alpha);expPaintSector(sc,overlay,rad,alpha);}finally{sc.restore();}
            var result=gpuPass(source,0,segs);if(!result)return false;c.drawImage(result,-clipRad,-clipRad,side,side);return true;
          }catch(e){engineFallback(gpuGeneration,"鏡像描画失敗");return false;}
        }
        function gpuExtractHighlights(source){return gpuPass(source,1,1);}
