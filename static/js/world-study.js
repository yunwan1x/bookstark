import {byId, tr, el, button, read} from './world-ui.js';
import {createDesk} from './world-desk.js';

export const shelves = ['bookmarks','articles','notes','tasks'];
export function createStudy(places,enter,back) {
    const room=byId('study'), home=byId('studyHome'), tabs=byId('studyTabs'), root=byId('desk');
    const desk=createDesk({root,enter,back});
    const counts=new Map();
    let controller;
    for (const key of shelves) {
        const [name,short]=places[key];
        const stand=button('',()=>enter(key),'study-stand');
        const tab=button('',()=>enter(key),'study-tab');
        for(const b of [stand,tab]){
            b.dataset.shelf=key;
            b.setAttribute('aria-label',name);
            b.append(el('span','study-object'));
        }
        const plate=el('span','study-brass'),total=el('small');
        counts.set(key,total);
        plate.append(el('b','',name),total);
        stand.append(plate);
        tab.append(el('span','',short));
        tabs.append(tab);
        byId('studyItems').append(stand);
    }
    async function updateCounts() {
        const {signal}=controller=new AbortController();
        try {
            const {sections,stats}=await read('/api/home?limit=5',signal);
            if(signal.aborted)return;
            for(const {key,total} of sections){
                if(!counts.has(key))continue;
                counts.get(key).textContent=key==='tasks' ?
                    tr(stats.pending_tasks+' 项待办',stats.pending_tasks+' open') :
                    tr('共 '+total+' '+({notes:'则',bookmarks:'个',articles:'篇'})[key],total+' total');
            }
        } catch {
            if(!signal.aborted)for(const badge of counts.values())badge.textContent='';
        }
    }
    const all=byId('deskControls');
    const showSearch=button('',()=>{
        byId('searchBox').hidden=false;
        byId('query').focus();
    },'round','magnifying-glass');
    showSearch.title=tr('搜索全部内容','Search everything');
    showSearch.setAttribute('aria-label',showSearch.title);
    all.append(showSearch);
    return {
        ...desk,
        show(key,detail,arrival){
            controller?.abort();
            const writing=shelves.includes(key);
            room.hidden=!writing && key!=='study';
            home.hidden=key!=='study';
            tabs.hidden=root.hidden=all.hidden=!writing;
            room.classList.toggle('arriving',arrival);
            room.classList.toggle('working',writing);
            if(key==='study')updateCounts();
            if(writing){
                for(const b of tabs.children) {
                    if(b.dataset.shelf===key)b.setAttribute('aria-current','page');
                    else b.removeAttribute('aria-current');
                }
                all.append(byId('viewAll'));
                byId('viewAll').classList.add('round');
                byId('viewAll').title=places[key][0];
            } else {
                document.querySelector('.station-head').append(byId('viewAll'));
                byId('viewAll').classList.remove('round');
                byId('viewAll').removeAttribute('title');
            }
            desk.show(writing?key:'',detail);
        }
    };
}
