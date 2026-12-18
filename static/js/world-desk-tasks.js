import {el, tr, button, read, save, notify, icon, link} from './world-ui.js';
import {group, field, labeled, collection, feedback, modal, narrow, sourceButton, sourceSuffix, splitSource, search, summary, thumbnails, addThumbnail} from './world-desk-ui.js';

function date(offset=0) {
    const d=new Date();
    d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
const columns={today:tr('今天','Today'),later:tr('接下来','Later'),done:tr('已完成','Done')};
const column=t=>t.done?'done':t.due_date && t.due_date<=date()?'today':'later';
function splitTask(t) {
    const {content,url}=splitSource(t.content);
    const [title,...detail]=content.split('\n');
    return {title,detail:detail.join('\n'),url};
}
function same(a,b) {
    return a.done===b.done && a.content===b.content && a.due_date===b.due_date && a.parent_id===b.parent_id;
}
function dueName(raw) {
    if(raw===date())return tr('今天','Today');
    if(raw===date(1))return tr('明天','Tomorrow');
    if(!raw)return tr('待安排','Unscheduled');
    return raw<date()?tr('已逾期 ','Overdue ')+raw:raw;
}

export function createBoard({root,enter}) {
    const filter={keyword:''};
    const writes=new Set();
    let draft='', when=0, refresh, dragging, loading=false;
    function announce(text,old,next) {
        feedback(text,'undo',tr('撤销','Undo'),async e=>{
            e.currentTarget.disabled=true;
            await change(next,old,false);
        });
    }
    // The task API's PUT is a replacement. Retain parent/topic and refuse to
    // undo over more recent edits; completion only uses the narrower PATCH.
    async function change(old,next,undoable=true,fromForm=false) {
        const id=old.task_id;
        if(writes.has(id))return;
        writes.add(id);
        try {
            const path='/api/tasks/'+id;
            const {data:live}=await read(path);
            if(!same(live,old))throw new Error(tr('任务已更新，请重新打开。','Task changed. Please reopen it.'));
            if(next.content===old.content && next.due_date===old.due_date) {
                if(next.done!==old.done)await save(path+'/done',{done:next.done},'PATCH');
            } else {
                await save(path,{content:next.content,due_date:next.due_date,done:next.done,parent_id:live.parent_id},'PUT');
            }
            if(undoable)announce(next.done?tr('已完成','Completed'):tr('任务已更新','Task updated'),old,next);
            else notify(tr('已撤销','Undone'));
        } catch(error) {
            if(fromForm)throw error;
            notify(error.message);
        } finally {
            writes.delete(id);
            refresh?.();
        }
    }
    function taskForm({task,title='',detail='',url=''}={}) {
        if(task)({title,detail,url}=splitTask(task));
        const text=field('text',tr('任务名称','Task'),title,'title');
        const due=field('date',tr('安排日期','Due date'),task?.due_date||date(),'due');
        const notes=field('textarea',tr('备注','Notes'),detail,'detail');
        const done=field('checkbox',tr('已完成','Done'),'1','done');
        done.checked=!!task?.done;
        text.maxLength=notes.maxLength=1000;
        due.required=text.required=true;
        notes.rows=4;
        const fields=[labeled(text),labeled(due),labeled(notes),sourceButton(url,enter)];
        if(task) {
            const toggle=group('label','toggle',done,tr('已完成','Done'));
            toggle.htmlFor=done.id;
            fields.push(toggle,link(tr('在待办页打开','Open task page'),'/notes?tab=tasks&task_id='+task.task_id,'source'));
        }
        modal(root,task?tr('任务详情','Task details'):tr('转为任务','Create task'),fields,
            task?tr('保存修改','Save'):tr('添加任务','Add task'),async data=>{
                if(!data.title.trim())throw new Error(tr('请填写任务名称。','Task name required.'));
                const content=data.title.trim()+(data.detail?'\n'+data.detail:'')+sourceSuffix(url);
                if(Array.from(content).length>1000)throw new Error(tr('任务含备注及来源最多 1000 字，请缩短内容。','Shorten task, notes and source to 1000 characters.'));
                if(task)return change(task,{...task,content,due_date:data.due,done:!!data.done},true,true);
                const item=await save('/api/tasks',{content,due_date:data.due});
                feedback(tr('已加入任务板','Task added'),'view-task',tr('查看','View'),()=>enter('tasks',{id:item.task_id}));
                refresh?.();
            });
        text.focus();
    }
    async function inspect(id, signal) {
        try {
            const {data}=await read('/api/tasks/'+id,signal);
            if(!signal.aborted)taskForm({task:data});
        } catch {
            if(!signal.aborted)notify(tr('任务不存在或已无权查看。','Task no longer available.'));
        }
    }
    function show({surface,signal,detail}) {
        surface.classList.add('pinboard');
        const state=el('span','status'), meter=el('i');
        const quick=field('text',tr('加一件要做的事…','Add something to do…'),draft);
        quick.maxLength=1000;
        quick.id='quickTitle';
        quick.required=true;
        quick.oninput=()=>draft=quick.value;
        const select=el('select');
        select.setAttribute('aria-label',tr('安排时间','Due date'));
        const week=7-(new Date().getDay()||7);
        select.add(new Option(tr('今天','Today'),0));
        select.add(new Option(tr('明天','Tomorrow'),1));
        if(week>1)select.add(new Option(tr('本周日','Sunday'),week));
        select.add(new Option(tr('一周后','Next week'),7));
        select.value=String(when);
        if(!select.value)select.value='0';
        select.onchange=()=>when=Number(select.value);
        const confirm=button(tr('添加','Add'),null,'primary','plus');
        confirm.type='submit';
        quick.disabled=confirm.disabled=loading;
        const form=group('form','quick',quick,select,confirm);
        const lanes=el('div');
        lanes.id='lanes';
        const query=search('tasks',tr('搜索任务','Search tasks'),filter,()=>load());
        const bar=group('div','bar',el('h1','',tr('任务板','Task board')),query,state,group('div','meter',meter));
        surface.append(bar,form,lanes);
        const load=collection({node:lanes, signal, path:'/api/tasks',rowKey:'task_id',pageSize:100,params:()=>({keyword:filter.keyword}),render});
        refresh=load;
        signal.addEventListener('abort',()=>{refresh=null;dragging=null},{once:true});
        form.onsubmit=async e=>{
            e.preventDefault();
            const content=quick.value.trim();
            if(!content||loading)return;
            loading=quick.disabled=confirm.disabled=true;
            try {
                await save('/api/tasks',{content,due_date:date(Number(select.value))});
                draft='';
                notify(tr('任务已添加','Task added'));
            } catch(error){notify(error.message)}
            finally {
                loading=false;
                const active=root.querySelector('#quickTitle');
                if(active){
                    active.value=draft;
                    active.disabled=active.form.querySelector('.primary').disabled=false;
                    if(!draft){
                        root.querySelector('#desk-tasks').value=filter.keyword='';
                        refresh?.();
                    }
                    if(!signal.aborted)active.focus({preventScroll:true});
                }
            }
        };
        function move(item,to) {
            if(column(item)===to)return;
            const next={...item,done:to==='done'};
            if(to==='today')next.due_date=date();
            if(to==='later' && (!item.due_date || item.due_date<=date()))next.due_date=date(1);
            change(item,next);
        }
        function slip(item) {
            const {content,url}=splitSource(item.content);
            const images=thumbnails(content);
            const title=/!\[|<img/i.test(content)
                ? summary(content).split('\n')[0].trim()||tr('图片待办','Image task')
                : content.split('\n')[0]||item.content;
            const check=field('checkbox',title);
            check.checked=item.done;
            check.disabled=writes.has(item.task_id);
            check.onchange=()=>{
                check.disabled=true;
                change(item,{...item,done:check.checked});
            };
            const tap=group('label','check',check);
            check.id='task-check-'+item.task_id;
            tap.htmlFor=check.id;
            const open=button('',()=>taskForm({task:item}),'taskTitle');
            const description=group('small','',icon(item.done?'circle-check':'calendar-days'),' ',item.done?columns.done:dueName(item.due_date));
            if(url)description.append('　',icon('link'));
            if(item.child_total)description.append('　',icon('list-check'),' '+item.child_done+'/'+item.child_total);
            open.append(el('b','',title),description);
            addThumbnail(open,images);
            const entry=group('div','slip',tap,open);
            entry.dataset.task=item.task_id;
            entry.draggable=!narrow.matches;
            entry.ondragstart=e=>{
                dragging=item; e.dataTransfer.effectAllowed='move';
                e.dataTransfer.setData('text/plain',String(item.task_id));
                entry.classList.add('dragging');
            };
            entry.ondragend=()=>{
                dragging=null;
                entry.classList.remove('dragging');
                for(const x of lanes.querySelectorAll('.over'))x.classList.remove('over');
            };
            return entry;
        }
        function render(rows,total) {
            const done=rows.filter(r=>r.done).length;
            state.textContent=tr('已完成 ','Done ')+done+' / '+rows.length+(rows.length<total?' · '+tr('共 ','of ')+total:'');
            meter.style.width=(rows.length?done/rows.length*100:0)+'%';
            const offsets=Array.from(lanes.querySelectorAll('.slips'),n=>n.scrollTop);
            const y=lanes.scrollTop;
            lanes.replaceChildren();
            Object.entries(columns).forEach(([col,label],index)=>{
                const items=rows.filter(t=>column(t)===col);
                const slips=group('div','slips',...items.map(slip));
                if(!items.length)slips.append(el('p','clear',tr('暂无任务','No tasks')));
                const lane=group('section','lane '+col,group('h2','',label,el('small','',items.length)),slips);
                lane.dataset.lane=col;
                lane.ondragover=e=>{
                    if(!dragging)return;
                    e.preventDefault();lane.classList.add('over');
                };
                lane.ondragleave=e=>{if(!lane.contains(e.relatedTarget))lane.classList.remove('over')};
                lane.ondrop=e=>{
                    if(!dragging)return;
                    e.preventDefault();lane.classList.remove('over');
                    move(dragging,col);dragging=null;
                };
                lanes.append(lane);
                slips.scrollTop=offsets[index]||0;
            });
            lanes.scrollTop=y;
        }
        load();
        if(detail.id)inspect(detail.id,signal);
    }
    return {show,dirty:()=>!!draft||loading||writes.size>0,plan:taskForm};
}
