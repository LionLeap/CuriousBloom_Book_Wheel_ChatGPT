'use strict';
const $=s=>document.getElementById(s);
const fields=['bookName','bookAuthor','bookThought'];
let books=[],index=0,revision=0,uploadRun=0,summaryTouched=false,generated=null,previewUrl=null,busy=false;
const themeRules=[
 {name:'思维与决策',pattern:/思考|决策|博弈|逻辑|统计|查理|批判|概率|毛泽东|判断|认知|thinking|decision|game theory/i,idea:'多看一个角度，再做判断。'},
 {name:'人性与关系',pattern:/对话|合作|关系|沟通|界限|边界|权力|心理|人性|朋友|情绪|communication|boundar|relationship|power/i,idea:'理解他人，也尊重自己的界限。'},
 {name:'时间与财富',pattern:/时间|四千周|财富|理财|花钱|富有|金钱|投资|经济|精要|money|wealth|time|essentialism/i,idea:'把时间和资源留给真正重要的事。'},
 {name:'学习与创造',pattern:/学习|创作|创造|习惯|艺术|语言|写作|中文|设计|阅读|learning|creative|habit|art|writing/i,idea:'从一次小小的练习开始。'},
 {name:'哲学与生命',pattern:/庄子|心经|生命|哲学|人生|自然|健康|控糖|快递|生活|死亡|禅|philosophy|life|nature|health/i,idea:'留意生活本身，而不只寻找答案。'}
];
function themesFor(list){return themeRules.map(rule=>({name:rule.name,n:list.filter(b=>rule.pattern.test([b.name,b.thought].join(' '))).length})).filter(t=>t.n).sort((a,b)=>b.n-a.n).map(t=>t.name);}
function suggestSummary(list){const themes=themesFor(list);const titles={'思维与决策':'理性思考者','人性与关系':'关系探索者','时间与财富':'时间规划者','学习与创造':'终身学习者','哲学与生命':'生活探索者'};return {title:themes.length>=3?'生活探索者':titles[themes[0]]||'阅读探索者',themes};}
function status(s){$('uploadStatus').textContent=s;}
function markChanged(){revision++;if(generated){$('resultStatus').textContent='信息已修改，请重新生成后下载。';$('downloadHtml').disabled=$('downloadGif').disabled=true;}}
function refreshSummary(force=false){if(!books.length)return;const result=suggestSummary(books);if(force||!summaryTouched)$('summaryTitle').value=result.title;}
function showBook(){
 const b=books[index];if(!b)return;
 for(const id of [...fields,'makeSummary','summaryTitle'])$(id).disabled=false;
 $('bookCover').src=b.src;$('bookCover').alt=b.name||'书籍封面';$('bookIndex').textContent='第 '+(index+1)+' 本书';$('counter').textContent=(index+1)+' / '+books.length;
 fields.forEach((f,i)=>$(f).value=b[['name','author','thought'][i]]||'');
 $('prevBook').disabled=index===0;$('nextBook').disabled=index===books.length-1;
 $('coverOrder').querySelectorAll('button').forEach((btn,i)=>btn.setAttribute('aria-current',i===index?'true':'false'));
}
function showCoverOrder(){
 const strip=$('coverOrder');strip.replaceChildren();
 books.forEach((b,i)=>{const btn=document.createElement('button');btn.type='button';btn.title=b.filename;btn.setAttribute('aria-label','查看第 '+(i+1)+' 本书');const img=document.createElement('img');img.src=b.src;img.alt='';const num=document.createElement('span');num.textContent=i+1;btn.append(img,num);btn.onclick=()=>{index=i;showBook();$('bookEditor').scrollIntoView({behavior:'smooth',block:'nearest'});};strip.append(btn);});
 strip.hidden=!books.length;$('coverOrderLabel').hidden=!books.length;
}
function loadImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('无法读取图片'));img.src=src;});}
async function compress(file){const url=URL.createObjectURL(file);try{const img=await loadImage(url);const s=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*s));canvas.height=Math.max(1,Math.round(img.naturalHeight*s));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.82);}finally{URL.revokeObjectURL(url);}}
function makePrompt(count){
 return '请按我上传的书籍封面原顺序'+(count?'（共 '+count+' 张）':'')+'，识别每本书的书名和作者，并根据你可靠掌握的书籍内容，用一句简洁的中文概括每本书最值得记住的核心思想（建议10–25字）。例：庄子 | 庄周 | 外化而内不化。不要假装知道我的个人感悟，不要编造原文名言或书籍内容。无法可靠确认的项目留空；只看封面无法了解中心思想时也留空。每张图片必须对应一行，即使信息全部不确定也保留空字段“ | | ”。如果我另有自己的感悟，优先用我的原话。严格输出纯文本，每行一本：书名 | 作者 | 一句话总结。不要编号、表头、代码块或解释，不要添加额外书籍。';
}
async function copyPrompt(){
 const prompt=makePrompt(books.length);
 try{await navigator.clipboard.writeText(prompt);$('bulkStatus').textContent='指令已复制。请自行打开 ChatGPT 或其他支持图片的 AI，上传相同封面并粘贴指令。';}
 catch{const fallback=$('promptFallback');fallback.hidden=false;fallback.value=prompt;fallback.focus();fallback.select();$('bulkStatus').textContent='请复制上面的指令，再自行打开你常用的 AI。';}
}
$('copyPrompt').onclick=copyPrompt;
function parseBookRows(input){
 let rows=String(input||'').replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!/^\x60{3}(?:\w+)?$/.test(x));
 rows=rows.filter(x=>!/^\|?\s*:?-{2,}:?\s*(?:[|｜]\s*:?-{2,}:?\s*)+\|?$/.test(x));
 const parsed=[];
 for(let row of rows){
  row=row.replace(/^\s*(?:\d+[.、)）]\s*|[-*]\s+)/,'');
  if(row.startsWith('|')&&row.endsWith('|')&&(row.match(/\|/g)||[]).length>=4)row=row.slice(1,-1);
  const parts=row.split(/[|｜]/).map(x=>x.trim());
  if(/^(?:书名|书籍名称|title)$/i.test(parts[0])&&/^(?:作者|author)$/i.test(parts[1]||''))continue;
  if(parts.length<2)throw new Error('每行须使用竖线 | 分隔书名、作者和一句话总结。');
  const clean=x=>/^(?:不确定|未知|无法确认|无|N\/A|unknown)$/i.test(x||'')?'':x||'';
  parsed.push({name:clean(parts[0]),author:clean(parts[1]),thought:parts.length>=3?clean(parts.slice(2).join(' | ')):null});
 }
 return parsed;
}
$('applyBulk').onclick=()=>{
 if(!books.length){$('bulkStatus').textContent='请先上传封面。';return;}
 let rows;try{rows=parseBookRows($('bulkText').value);}catch(err){$('bulkStatus').textContent=err.message;return;}
 if(!rows.length){$('bulkStatus').textContent='请先粘贴 AI 返回的书单。';return;}
 if(rows.length!==books.length){$('bulkStatus').textContent='书单有 '+rows.length+' 行，封面有 '+books.length+' 张。请核对顺序及数量，暂未填入任何内容。';return;}
 if(books.some(b=>b.name||b.author||b.thought)&&!window.confirm('重新填入会替换现有书名、作者及书单中提供的一句话总结，是否继续？'))return;
 rows.forEach((r,i)=>{const b=books[i];b.name=r.name;b.author=r.author;if(r.thought!==null)b.thought=r.thought;});
 index=0;showBook();refreshSummary();markChanged();$('bulkStatus').textContent='已填入 '+rows.length+' 本书。请逐本核对，可直接修改三项内容。';$('bookEditor').scrollIntoView({behavior:'smooth',block:'nearest'});
};
$('files').addEventListener('change',async e=>{
 const files=Array.from(e.target.files||[]);if(!files.length)return;
 if(books.length&&!window.confirm('重新上传会替换当前封面及已填写的书单，是否继续？')){e.target.value='';return;}
 const run=++uploadRun;const usable=files.slice(0,21);$('generate').disabled=true;$('applyBulk').disabled=true;
 status('正在读取封面…');let list=[],failed=[];
 for(const f of usable){try{const src=await compress(f);list.push({name:'',author:'',thought:'',src,full:src,filename:f.name});}catch{failed.push(f.name);}}
 if(run!==uploadRun)return;
 if(failed.length){status('有 '+failed.length+' 张封面无法读取（'+failed.join('、')+'）。为避免书单错位，本批未导入；请换成 JPG、PNG 或 WebP 后重新上传。');$('generate').disabled=!books.length;$('applyBulk').disabled=!books.length;e.target.value='';return;}
 if(!list.length){status('没有可读取的图片，请选择 JPG、PNG 或 WebP。');$('generate').disabled=!books.length;$('applyBulk').disabled=!books.length;return;}
 books=list;index=0;summaryTouched=false;$('bulkText').value='';$('bulkStatus').textContent='';$('promptFallback').hidden=true;
 showCoverOrder();showBook();refreshSummary(true);markChanged();$('generate').disabled=false;$('applyBulk').disabled=false;
 status('已上传 '+list.length+' 本书'+(files.length>21?'（仅使用前21张）':'')+'。请按下方编号顺序将相同封面发给你常用的 AI。');e.target.value='';
});
fields.forEach((f,i)=>$(f).addEventListener('input',()=>{if(!books[index])return;const b=books[index];b[['name','author','thought'][i]]=$(f).value;if(i===0||i===2)refreshSummary();markChanged();}));
$('prevBook').onclick=()=>{if(index>0){index--;showBook();}};$('nextBook').onclick=()=>{if(index<books.length-1){index++;showBook();}};
$('summaryTitle').oninput=()=>{summaryTouched=true;markChanged();};$('makeSummary').onclick=()=>{summaryTouched=false;refreshSummary(true);markChanged();};
function safeJSON(x){return JSON.stringify(x).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');}
function finalRecords(){return books.map((b,i)=>({name:b.name.trim()||'第 '+(i+1)+' 本书',author:b.author.trim(),thought:b.thought.trim(),src:b.src,full:b.src,placeholder:false}));}
function makeHTML(list,reading){return WHEEL_TEMPLATE.replace('__RECORDS__',()=>safeJSON(list)).replace('__READING__',()=>safeJSON(reading));}
function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
$('generate').onclick=()=>{
 if(!books.length)return;const list=finalRecords(),title=$('summaryTitle').value.trim(),reading={title};const html=makeHTML(list,reading);
 generated={list,reading,html,revision};if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(new Blob([html],{type:'text/html'}));
 document.querySelector('.sample').hidden=true;$('livePreview').hidden=false;$('livePreview').src=previewUrl;
 $('previewCaption').textContent='你的年度阅读摩天轮 · 点击书籍查看阅读记忆';
 $('result').hidden=false;$('downloadHtml').disabled=false;$('downloadGif').disabled=false;
 $('resultStatus').textContent='生成成功！可以预览并下载。';
 if(innerWidth<740)$('livePreview').scrollIntoView({behavior:'smooth',block:'center'});
};
$('downloadHtml').onclick=()=>{if(generated&&generated.revision===revision)download(new Blob([generated.html],{type:'text/html;charset=utf-8'}),'我的2026年度阅读摩天轮.html');};
function rounded(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function fit(ctx,img,x,y,w,h){const s=Math.min(w/img.naturalWidth,h/img.naturalHeight);const a=img.naturalWidth*s,b=img.naturalHeight*s;ctx.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);}
function wrapped(ctx,text,x,y,maxWidth,lineHeight,maxLines=5){let lines=[],line='';for(const c of String(text||'')){if(c==='\n'||ctx.measureText(line+c).width>maxWidth){lines.push(line);line=c==='\n'?'':c;}else line+=c;}if(line)lines.push(line);if(lines.length>maxLines){lines=lines.slice(0,maxLines);lines[maxLines-1]=lines[maxLines-1].slice(0,-1)+'…';}lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight));return y+lines.length*lineHeight;}
async function makeGIF(snapshot){
 const width=880,height=660,canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{willReadFrequently:true}),s=width/1984;
 const landscape=WHEEL_TEMPLATE.match(/<img class="landscape" alt="" src="([^"]+)"/)[1],bg=await loadImage(landscape),imgs=await Promise.all(snapshot.list.map(b=>loadImage(b.src)));const writer=new GifWriter(width,height);
 function overview(angle){ctx.fillStyle='#fff9e5';ctx.fillRect(0,0,width,height);ctx.save();ctx.scale(s,s);ctx.drawImage(bg,-.28981855*1984,-.00806452*1488,1.35483871*1984,1.01612903*1488);
 imgs.forEach((img,i)=>{const a=angle-Math.PI/2+i*Math.PI*2/imgs.length,x=723+560*Math.cos(a),y=704+566*Math.sin(a);ctx.fillStyle='#f1efe4';ctx.strokeStyle='#465452';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y,76,59,0,0,2*Math.PI);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(x,y-58);ctx.lineTo(x,y-69);ctx.stroke();ctx.save();rounded(ctx,x-48,y-44,96,88,18);ctx.clip();ctx.fillStyle='#fffdf4';ctx.fillRect(x-48,y-44,96,88);fit(ctx,img,x-48,y-44,96,88);ctx.restore();});
 ctx.fillStyle='#171717';ctx.textAlign='center';const x=1649;ctx.font='46px Georgia,serif';ctx.fillText('A Year in Books 2026',x,210);ctx.font='32px sans-serif';ctx.fillText('2026 阅读记忆',x,261);
 if(snapshot.reading.title){ctx.font='25px sans-serif';ctx.fillText('年度阅读人格',x,367);ctx.font='bold 54px sans-serif';ctx.fillText(snapshot.reading.title,x,428,470);}
 ctx.fillStyle='rgba(255,252,244,.90)';ctx.fillRect(0,1414,1984,74);ctx.fillStyle='#252525';ctx.font='31px sans-serif';ctx.fillText('@ 2026 Curious Bloom制作',992,1463);ctx.restore();}
 function detail(i,angle){overview(angle);ctx.fillStyle='rgba(32,45,45,.70)';ctx.fillRect(0,0,width,height);ctx.fillStyle='#fffcf4';rounded(ctx,95,105,690,450,12);ctx.fill();fit(ctx,imgs[i],120,132,260,396);ctx.fillStyle='#303b39';ctx.textAlign='left';const b=snapshot.list[i];ctx.font='bold 30px sans-serif';let y=wrapped(ctx,b.name,410,186,345,37,3);if(b.author){ctx.font='20px sans-serif';y=wrapped(ctx,b.author,410,y+10,345,28,3);}ctx.font='24px sans-serif';if(b.thought)wrapped(ctx,b.thought,410,y+32,345,32,6);}
 const emit=(delay)=>writer.frame(ctx.getImageData(0,0,width,height).data,delay,112);
 // Whole-wheel overview is the first frame. Three book details, then return to the overview.
 for(let i=0;i<8;i++){overview(i*.014);emit(250);await new Promise(r=>setTimeout(r,0));}
 for(let i=0;i<Math.min(3,imgs.length);i++){detail(i,.12+i*.02);emit(900);await new Promise(r=>setTimeout(r,0));}
 for(let i=0;i<5;i++){overview(.19+i*.016);emit(250);await new Promise(r=>setTimeout(r,0));}
 return writer.finish();
}
$('downloadGif').onclick=async()=>{if(busy||!generated||generated.revision!==revision)return;busy=true;const snapshot=generated;$('downloadGif').disabled=true;$('resultStatus').textContent='正在制作 GIF，手机上可能需要几十秒…';try{const blob=await makeGIF(snapshot);download(blob,'我的2026年度阅读摩天轮.gif');$('resultStatus').textContent='GIF 已生成（GIF 不包含声音）。';}catch(err){$('resultStatus').textContent='GIF 生成失败，请尝试桌面浏览器，或先下载互动 HTML。';console.error(err);}finally{busy=false;$('downloadGif').disabled=!generated||generated.revision!==revision;}};

// Show the same current wheel design in the initial (still) example, without theme labels.
if($('samplePreview') && typeof SAMPLE_RECORDS!=='undefined'){
 const example=makeHTML(SAMPLE_RECORDS,{title:'生活探索者'})
   .replace('let paused=motion.matches','let paused=true')
   .replace('</style>','html,body{min-height:0;height:100%;overflow:hidden}body{display:block;min-height:0}main{width:100%;margin:0}.controls{display:none}.photo{pointer-events:none}</style>');
 $('samplePreview').srcdoc=example;
}
