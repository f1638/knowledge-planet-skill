import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
const root=process.cwd(), lib=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../assets');
const action=process.argv[2]||'status', cmd=()=>JSON.parse(fs.readFileSync(0,'utf8')), hash=s=>createHash('sha256').update(s).digest('hex');
const print=x=>console.log(JSON.stringify(x,null,2)), ok=(v,m)=>{if(!v)throw Error(m)};
function loc(...a){let p=root;for(const n of a){p=path.join(p,n);ok(!fs.lstatSync(p,{throwIfNoEntry:false})?.isSymbolicLink(),'请勿使用指向其他目录的链接')}return p}
function read(p){return fs.readFileSync(p,'utf8')}
function write(p,s){if(fs.existsSync(p)&&read(p)===s)return;const tmp=p+'.'+randomUUID();fs.writeFileSync(tmp,s,{flag:'wx'});fs.renameSync(tmp,p);ok(read(p)===s,'写入未核实')}
const home=loc('.kb'),stateFile=loc('.kb','state.json'),notes=loc('知识笔记'), web=loc('kb-site');
const kinds=['目标','现状','计划','行动','复盘','方法','知识'];
const themes=[
 ['读书',/阅读|读书|作者|书中|笔记摘录|读完|书评|书单|一章|这本书|《.+?》/],
 ['生活',/生活|睡眠|健身|家庭|做饭|运动|周末|旅行|习惯|孩子|早餐|跑步|散步|菜谱|朋友|咖啡/],
 ['学习',/学习|课程|备考|复习|练习|外语|英语|编程|考试|记忆|语法|培训|技能|教程/],
 ['工作',/工作|项目|合同|客户|会议|运营|同事|创业|方案|产品|销售|合作|团队|设计稿|交付|访谈|预约|报价/],
 ['灵感',/灵感|创意|构想|想法|点子|选题|突然想到|试着设计/]
];
function tagsFor(n){
 const match=themes.filter(([,rx])=>rx.test(n.title+' '+n.body)).map(([t])=>t);
 if(!match.length){const t=themes.find(([,rx])=>rx.test(n.project));if(t)match.push(t[0])}
 if(!match.length)match.push(n.type==='知识'?'灵感':'工作');
 return match.slice(0,3)
}
function tags(value,n){
 if(value==null||Array.isArray(value)&&value.length===0)return tagsFor(n);
 ok(Array.isArray(value)&&value.every(t=>typeof t==='string'),'标签必须为短词数组');
 const clean=[...new Set(value.map(t=>t.trim().replace(/^[#＃]+/,'').trim()).filter(Boolean))];
 ok(clean.length>0&&clean.length<=3&&clean.every(t=>plain(t,12)&&!/[<>]/.test(t)&&!kinds.includes(t)&&t!=='全部'),'请使用一至三个场景短词，类型另存');
 return clean;
}
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
function valid(d){return /^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d}
function plain(x,n){return typeof x==='string'&&x.trim()&&x.length<=n&&!/[\r\n\0]/.test(x)}
function validate(n){
 ok(/^[a-f0-9]{12}$/.test(n.id)&&kinds.includes(n.type),'未知类型或编号');
 ok(plain(n.title,110)&&plain(n.project,45)&&plain(n.status,26)&&valid(n.date)&&(!n.review||valid(n.review)),'检查标题、项目、状态或日期');
 ok(typeof n.body==='string'&&n.body.trim()&&Array.isArray(n.links)&&n.links.every(x=>typeof x==='string')&&typeof n.show==='boolean','内容、关联或展示设置有误');
 ok(n.status!=='已验证'||(n.type!=='方法'||n.parent||n.links.length>0),'方法升为已验证须关联来源复盘');
 ok(!/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[a-zA-Z0-9_-]{22,}|\bBearer\s+[a-zA-Z0-9._-]{18,})/i.test(n.title+n.body),'笔记可能包含凭据，请移除');
}
const sections={
 目标:[['目标与范围','结果','对象','负责人','期限'],['衡量与验收','基线','统计口径','数据源','验收','证据'],['约束与调整','资源','风险','检查点','调整条件']],
 现状:[['事实与范围','期间','对象','数值','口径'],['来源与可信度','来源','采集时间','证据','依据','不确定性'],['差距与待核项','差距','缺口','验证方式','下一步']],
 计划:[['要解决的问题','差距','原因','策略'],['成效标准','核心指标','基线','期限','验收','证据'],['执行条件','负责人','资源','依赖','风险','调整条件']],
 行动:[['目的与责任','目的','负责人','期限'],['交付与验收','交付','验收','证据要求'],['执行步骤','步骤','依赖','分支'],['实际结果与证据','实际结果','例外','证据'],['效果复盘','复盘条件','验证指标']],
 复盘:[['观察设计','观察期','基线','预期','样本'],['实际结果与证据','实际结果','证据','限制'],['判断与后续','结论','下一步','负责人','再验证条件']],
 方法:[['适用范围','适用条件','限制','风险'],['操作与验收','步骤','验收','例外'],['验证与维护','验证依据','失效条件','版本']],
 知识:[['出处与背景','来源','时间','背景'],['理解与应用','观点','个人理解','用途','例子'],['边界与延伸','限制','疑问','下一步']]
};
const parentText={目标:'上级目标',现状:'对照目标',计划:'主目标',行动:'主计划',复盘:'原行动',方法:'来源复盘'};
function markdown(n,entries){
 const {body,title,fields,history,...meta}=n;
 const ref=id=>{const k=entries.find(r=>r.id===id);return '['+k.type+' · '+k.title.replace(/[\[\]\\]/g,'')+'](./'+id+'.md)'};
 const out=['# '+title,'<!-- '+JSON.stringify(meta).replaceAll('<','\\u003c').replaceAll('>','\\u003e')+' -->','',
 '> '+[n.project,n.type,n.status,n.date].join(' · ')+'  ','> '+n.tags.map(t=>'#'+t).join('  '),'','## 摘要','',body,'','<!-- /summary -->'];
 const used=new Set();
 const section=(heading,keys)=>{
  const lines=keys.filter(k=>Object.hasOwn(fields,k)).map(k=>{used.add(k);return '- **'+k+'**　'+fields[k]});
  if(lines.length)out.push('','## '+heading,'',...lines)
 };
 for(const [head,...keys] of sections[n.type])section(head,keys);
 section('补充信息',Object.keys(fields).filter(k=>!used.has(k)));
 if(n.review)out.push('','## 回看时间','','- '+n.review);
 out.push('','## 所属项目与关联','','- 所属项目　'+n.project);
 if(n.parent)out.push('- '+parentText[n.type]+'　'+ref(n.parent));
 for(const id of n.links)out.push('- 引用　'+ref(id));
 if(history?.length){
  out.push('','## 调整记录','');
  for(const h of history)out.push('- '+h.changed.slice(0,10)+'　'+h.title+'　'+h.reason,'  - 旧结果　'+(h.fields?.结果||h.body.split('\n')[0]),'  - 原期限　'+(h.fields?.期限||'未约定'));
  out.push('','<!-- history '+JSON.stringify(history).replaceAll('<','\\u003c').replaceAll('>','\\u003e')+' -->')
 }
 return out.join('\n')+'\n'
}
function parseMarkdown(s,info){
 const start='\n## 摘要\n\n',end='\n\n<!-- /summary -->';
 const a=s.indexOf(start),b=s.indexOf(end);ok(a>=0&&b>a,'缺少摘要分隔，检查 Markdown');
 const body=s.slice(a+start.length,b).trim(),other=s.slice(b+end.length);
 const fields=Object.fromEntries([...other.matchAll(/^- \*\*([^*]+)\*\*　(.+)$/gm)].map(m=>[m[1],m[2]]));
 const hist=other.match(/^<!-- history (.*) -->$/m);
 return {body,fields,...(hist?{history:JSON.parse(hist[1])}:{})}
}

function load(){
 let all=fs.readdirSync(notes).filter(x=>x.endsWith('.md')).map(f=>{
 let s=read(loc('知识笔记',f));let [,line,...rest]=s.split('\n');let info=JSON.parse(line.slice(5,-4));
 let n={...info,title:s.split('\n')[0].slice(2),...(info.version===3?parseMarkdown(s,info):{body:rest.join('\n').trim()})};validate(n);n.tags=tags(n.tags,n);ok(f===n.id+'.md','文件名与编号不一致');return n});
 return all.sort((a,b)=>b.date.localeCompare(a.date)||b.changed.localeCompare(a.changed))
}
const projectsFile=loc('.kb','projects.json'), pref=loc('.kb','preferences.md');
const pid=()=>randomUUID().replaceAll('-','').slice(0,12);
const projectKey=(scene,name)=>hash(JSON.stringify([scene,name])).slice(0,12);
const schema={
 目标:['结果','期限','验收'],现状:['期间','来源','口径'],计划:['差距','核心指标','期限'],
 行动:['交付','验收'],复盘:['观察期','实际结果','下一步'],方法:['适用条件','步骤','限制'],知识:['来源']
};
const states={
 目标:['进行中','待补充','已达成','已暂停','已取消'],
 现状:['待核','已核实','估算','假设','有冲突'],
 计划:['进行中','待补充','已暂停','已达成','已取消'],
 行动:['待执行','进行中','部分交付','已交付','已验收','已取消'],
 复盘:['需复核','已复盘'],方法:['待验证','已验证','需复核','已停用'],知识:['已记录','待核']
};
const upstream={目标:'目标',现状:'目标',计划:'目标',行动:'计划',复盘:'行动',方法:'复盘'};
const known=v=>plain(v,1200)&&!(/^(?:待定|待补充|待核|未知|不详|暂无|无|未定|未提供|待确认|[-—?？]+)$/u.test(v.trim()));
const norm=s=>s.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
const same=(a,b)=>a.projectId===b.projectId;
const safe=x=>!/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[a-zA-Z0-9_-]{22,}|\bBearer\s+[a-zA-Z0-9._-]{18,})/i.test(JSON.stringify(x));
function loadProjects(entries){
 const arr=fs.existsSync(projectsFile)?JSON.parse(read(projectsFile)):[];
 for(const p of arr)ok(p.id===projectKey(p.scene,p.name)&&plain(p.name,45)&&plain(p.scene,12),'项目清单异常');
 for(const n of entries){
  if(n.version!==3){
   n.projectId=projectKey('',n.project);n.scene='';
   if(!arr.some(p=>p.id===n.projectId))arr.push({id:n.projectId,name:n.project,scene:'',legacy:true})
  }else ok(arr.some(p=>p.id===n.projectId&&p.name===n.project&&p.scene===n.scene)||(!n.projectId&&!n.scene&&n.project==='随记'&&n.type==='知识'),'无法核对记录所属项目')
 }
 return arr
}
function authorize(p){
 ok(p.intent==='明确记录'||(p.intent==='持续授权'&&fs.existsSync(pref)&&read(pref).trim()),'缺少明确记录请求或已约定的持续授权，停止写入');
}
function check(n,all){
 const find=id=>all.find(k=>k.id===id);
 for(const id of n.links)ok(id!==n.id&&find(id)&&same(n,find(id)),'关联项缺失或跨项目');
 if(n.version!==3){
  if(n.type==='方法'&&n.status==='已验证')ok(all.some(k=>n.links.includes(k.id)&&k.type==='复盘'&&!['待核','待验证'].includes(k.status)),'需要同项目复盘支持');
  return
 }
 const f=n.fields;
 ok(safe(n)&&states[n.type].includes(n.status),'状态与类型不匹配或包含凭据');
 ok(f&&typeof f==='object'&&!Array.isArray(f)&&Object.entries(f).every(([k,v])=>plain(k,24)&&!/[<>*]/.test(k)&&plain(v,1200)),'fields 需为单行文字段');
 const missing=schema[n.type].filter(key=>!known(f[key]));
 const deferred=n.status==='待补充'?['期限','验收']:n.type==='现状'&&n.status==='待核'?['期间','口径']:[];
 ok(!missing.some(k=>!deferred.includes(k)),'缺少可核对内容：'+missing.join('、'));
 const parent=n.parent&&find(n.parent);
 if(n.parent){
  ok(parent&&parent.id!==n.id&&same(n,parent)&&parent.type===upstream[n.type],'主关联对象缺失、跨项目或类型不符');
  const seen=new Set([n.id]);let cur=parent;
  while(cur){ok(!seen.has(cur.id),'目标不能循环引用');seen.add(cur.id);cur=cur.parent&&find(cur.parent)}
 }else ok(!['计划','行动','复盘'].includes(n.type)&&!(n.type==='方法'&&n.status==='已验证'),'缺少主关联，不能用普通引用替代');
 ok(!n.scene||n.tags.includes(n.scene),'缺少项目场景');
 if(n.status==='已验证')ok(parent.status==='已复盘'&&known(parent.fields?.证据)&&known(f.验证依据)&&known(f.验收),'方法需要已复盘的证据、验证依据和验收方式');
 if(['已验收','已复盘','已达成','已核实'].includes(n.status))ok(known(f.证据),'须有可复核的证据');
 if(n.status==='已复盘')ok(known(f.基线)&&known(f.限制)&&parent.status==='已验收','效果复盘须有关联的已验收行动、基线和证据局限');
 if(['部分交付','已交付','已验收'].includes(n.status))ok(known(f.实际结果),'交付需要实际结果');
 if(n.status==='部分交付')ok(known(f.例外),'请记录未通过部分');
 if(n.status==='估算')ok(known(f.依据),'估算缺少依据');
 if(n.status==='假设')ok(known(f.验证方式),'假设缺少验证方式');
 if(n.status==='已达成')ok(n.links.some(id=>{const k=find(id);return k.type==='现状'&&k.status==='已核实'&&(!k.parent||k.parent===(n.type==='目标'?n.id:n.parent))}),'达成须引用同目标下已核实的现状');
}
function propose(p,entries,projects){
 authorize(p);
 const prev=p.id&&entries.find(n=>n.id===p.id);
 ok(!p.id||prev,'更新编号不存在');
 if(prev){
  ok(p.changed&&p.changed===prev.changed,'记录已变化或缺少版本，请重读');
  ok(!p.type||p.type===prev.type,'不能直接改写记录类型');
  ok(p.projectId===prev.projectId,'不能移动到其他项目');
  ok(!prev.parent||p.parent===undefined||prev.parent===p.parent,'不能直接改写主关联');
  ok(!(prev.show===false&&p.show===true)||p.publishConfirmed===true,'本地记录上线须单独授权');
 }
 const type=p.type??prev?.type;
 ok(kinds.includes(type),'请明确类型');
 const pr=projects.find(x=>x.id===p.projectId);
 ok(pr||(p.projectId===''&&type==='知识'&&(!p.project||p.project==='随记')),'必须指定有效项目 ID，零散知识可用空 ID');
 ok(!p.project||p.project===(pr?.name||'随记'),'项目名与编号不一致');
 const n={version:3,id:prev?.id||pid(),projectId:p.projectId,project:pr?.name||'随记',scene:pr?.scene||'',type,
 status:p.status??prev?.status??states[type][0],review:p.review??prev?.review??'',parent:p.parent??prev?.parent??'',
 show:p.show??prev?.show??false,title:p.title??prev?.title,body:p.body??prev?.body,fields:{...prev?.fields,...p.fields}};
 ok(typeof n.body==='string'&&typeof n.title==='string','需要标题与内容');
 n.body=n.body.trim();n.title=n.title.trim();
 const linkIds=p.links??prev?.links??[];ok(Array.isArray(linkIds),'引用编号需为数组');
 n.links=[...new Set(linkIds)].filter(k=>k!==n.parent);
 const custom=p.tags??prev?.tags??(n.scene?[n.scene]:null);
 n.tags=tags(custom,n);if(n.scene)n.tags=tags([n.scene,...n.tags],n);
 n.date=p.date??prev?.date??today();n.changed=new Date().toISOString();
 validate(n);ok(!n.body.includes('<!-- /summary -->'),'正文含保留标记');
 if(prev&&type==='目标'&&(n.title!==prev.title||n.body!==prev.body||schema.目标.some(k=>n.fields[k]!==prev.fields?.[k]))){
  ok(p.confirmGoalChange===true&&known(p.reason),'目标变更需要客户明确决定和调整原因');
  n.history=[...(prev.history||[]),{title:prev.title,body:prev.body,fields:prev.fields,status:prev.status,changed:prev.changed,reason:p.reason}];
 }else if(prev?.history)n.history=prev.history;
 ok(!entries.some(k=>k.id!==n.id&&same(n,k)&&k.type===n.type&&norm(k.title)===norm(n.title)),'已有同名记录，请 list 后按 id 更新');
 if(n.type==='复盘')ok(!entries.some(k=>k.id!==n.id&&k.type==='复盘'&&k.parent===n.parent&&k.fields?.观察期===n.fields.观察期),'同一行动同一观察期已有复盘，请更新');
 const changed=[...entries.filter(k=>k.id!==n.id),n];for(const k of changed)check(k,changed);
 return {prev,n}
}
function run(){
 if(['init','start'].includes(action)&&!fs.existsSync(stateFile)){
 ok(!fs.existsSync(web)&&!fs.existsSync(home)&&!fs.existsSync(notes),'现有目录未绑定，请核实来源，不能覆盖');
 fs.mkdirSync(home);fs.mkdirSync(notes);fs.mkdirSync(web);fs.mkdirSync(loc('kb-site','dist'));
 write(stateFile,JSON.stringify({space:randomUUID(),project_id:null,last:null},null,2));
 }
 if(!fs.existsSync(stateFile)){ok(action==='status','请在客户的固定项目根目录先运行 start');return print({initialized:false})}
 const st=JSON.parse(read(stateFile)),save=()=>write(stateFile,JSON.stringify(st,null,2));
 const manifest=loc('kb-site','.openai','hosting.json'), project=fs.existsSync(manifest)?JSON.parse(read(manifest)).project_id:null;
 if(project&&st.project_id)ok(project===st.project_id,'站点不匹配，停止发布');
 let entries=load(),projects=loadProjects(entries);for(const n of entries)check(n,entries);
 const exposed=entries.filter(n=>n.show);
 const visibleIds=new Set(exposed.map(n=>n.id));
 const data=exposed.map(({id,title,project,projectId,scene,type,status,date,tags,body,review,links,parent,fields})=>({id,title,project,projectId,scene,type,status,date,tags,body,review,fields,parent:visibleIds.has(parent)?parent:"",links:links.filter(id=>visibleIds.has(id))}));
 const nameFile=loc('.kb','name.txt');
 const brand=fs.existsSync(nameFile)?read(nameFile).trim():'知识星球';
 ok(plain(brand,48),'知识库名称需为 1 到 48 个字符的单行文本');
 const safeName=brand.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const page=fs.existsSync(path.join(lib,'index.html'))?read(path.join(lib,'index.html')).replaceAll('知识星球',()=>safeName).replace('<!--KB_DATA-->',()=>JSON.stringify(data).replaceAll('<','\\u003c')):'';
 ok(page,'缺少站点模板');
 const fingerprint=hash(page);
 if(action==='init'||action==='status')return print({initialized:true,...st,brand,manifest:project,records:entries.length,visible:data.length,needsPublish:st.last?.hash!==fingerprint,folder:web});
 if(action==='list')return print(entries);
 if(action==='projects')return print(projects);
 if(action==='project'){
  const p=cmd();authorize(p);
  ok(p.intent==='明确记录'&&plain(p.name,45)&&plain(p.scene,12)&&safe([p.name,p.scene]),'需要明确项目名与主场景');
  const name=p.name.trim(),scene=tags([p.scene],{})[0];
  ok(!['个人','随记','待定','未分类','默认'].includes(name)&&name!==scene,'请使用真实项目名');
  const sameName=projects.find(x=>norm(x.name)===norm(name)&&norm(x.scene)===norm(scene));
  if(sameName)return print({verified:true,changed:false,...sameName});
  const record={id:projectKey(scene,name),name,scene};
  write(projectsFile,JSON.stringify([...projects.filter(x=>!x.legacy),record],null,2));
  return print({verified:true,changed:true,...record})
 }
 if(action==='put'||action==='check'){
 const {prev,n}=propose(cmd(),entries,projects);
 if(action==='check')return print({valid:true,saved:false,project:n.project,type:n.type,status:n.status,parent:n.parent,show:n.show});
 if(prev&&Object.keys(n).every(k=>k==='changed'||(k==='fields'?JSON.stringify(Object.entries(prev[k]||{}).sort())===JSON.stringify(Object.entries(n[k]).sort()):JSON.stringify(prev[k])===JSON.stringify(n[k]))))return print({verified:true,id:n.id,changed:false});
 const {body,title,...fields}=n;const file=loc('知识笔记',n.id+'.md');
 const text=markdown(n,entries);
 const parsed=parseMarkdown(text,n);ok(parsed.body===body&&Object.keys(n.fields).every(k=>parsed.fields[k]===n.fields[k]),'Markdown 回读失败');
 write(file,text);ok(load().find(r=>r.id===n.id)?.body===body,'请复核内容');return print({verified:true,id:n.id,show:n.show,file,changed:true})
 }
 if(action==='bind'){
 const {project_id}=cmd();ok(plain(project_id,180)&&project_id===project&&(!st.project_id||st.project_id===project_id),'请核对官方工具生成的站点清单');st.project_id=project_id;save();return print({verified:true,project})
 }
 if(action==='build'||action==='start'){
 const dist=loc('kb-site','dist');ok(fs.readdirSync(dist).every(f=>f==='index.html'),'发现非模板文件，先核实部署目录');
 write(loc('kb-site','dist','index.html'),page);return print({folder:web,brand,hash:fingerprint,count:data.length,verified:true,project_id:st.project_id,manifest:project,needsPublish:st.last?.hash!==fingerprint})
 }
 if(action==='receipt'){
 const r=cmd();ok(st.project_id&&project===st.project_id&&project===r.project_id&&r.status==='succeeded'&&r.hash===fingerprint&&hash(read(loc('kb-site','dist','index.html')))===r.hash&&plain(r.id,180)&&plain(r.version_id,180),'站点、版本或内容未能核实');
 const url=new URL(r.url);ok(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash,'需要部署返回的 HTTPS 地址');
 st.last={url:url.href,version:r.version_id,deployment:r.id,hash:r.hash};save();return print({verified:true,url:r.url})
 }
 throw Error('可用操作 start、init、status、projects、project、list、check、put、build、bind、receipt');
}
try{run()}catch(e){console.error(e.message);process.exitCode=1}
