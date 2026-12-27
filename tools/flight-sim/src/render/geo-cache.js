// Optional origin-local cache. A blocked IndexedDB open or a full quota
// must never block the embedded atlas or leave a tile request hanging.
export function tileCache(offline=false){
  let db,keys,closed=false
  const ready=new Promise(resolve=>{
    let req
    try{ req=indexedDB.open('flight-sim-eox2016-terrarium',1) }
    catch{closed=true;resolve(false);return}
    const timeout=setTimeout(stop,2000)
    function stop(){
      clearTimeout(timeout)
      close()
      resolve(false)
    }
    function opened(){
      clearTimeout(timeout)
      resolve(!closed)
    }
    req.onupgradeneeded=()=>req.result.createObjectStore('tiles').createIndex('used','used')
    req.onblocked=req.onerror=stop
    req.onsuccess=()=>{
      db=req.result
      if(closed)return stop()
      db.onversionchange=close
      if(!offline)return opened()
      // Offline flights need only the keys present at departure. One
      // read-only lookup replaces a transaction for every uncached tile.
      try{
        const list=db.transaction('tiles').objectStore('tiles').getAllKeys()
        list.onsuccess=()=>{keys=new Set(list.result);opened()}
        list.onerror=stop
      }catch{stop()}
    }
  })
  function close(){
    closed=true
    db?.close()
  }
  async function read(key){
    if(!await ready||closed||keys&&!keys.has(key))return null
    return new Promise(resolve=>{
      const timeout=setTimeout(()=>{close();resolve(null)},2000)
      try{
        const store=db.transaction('tiles','readwrite').objectStore('tiles')
        const req=store.get(key)
        req.onerror=()=>{clearTimeout(timeout);resolve(null)}
        req.onsuccess=()=>{
          clearTimeout(timeout)
          const entry=req.result
          resolve(entry?.blob)
          if(!entry)keys?.delete(key)
          else if(!closed){
            try{store.put({used:Date.now(),blob:entry.blob},key)}catch{/* quota */}
          }
        }
      }catch{clearTimeout(timeout);resolve(null)}
    })
  }
  function write(key,blob){
    if(!db||closed)return
    try{
      const store=db.transaction('tiles','readwrite').objectStore('tiles')
      if(!blob){keys?.delete(key);store.delete(key);return}
      store.put({blob,used:Date.now()},key)
      const count=store.count()
      count.onsuccess=()=>{
        let remove=count.result-384
        if(remove<=0)return
        const oldest=store.index('used').openKeyCursor()
        oldest.onsuccess=()=>{
          const cursor=oldest.result
          if(!cursor)return
          store.delete(cursor.primaryKey)
          if(--remove>0)cursor.continue()
        }
      }
    }catch{/* storage unavailable, keep decoded tiles in memory */}
  }
  return {read,write,close,empty:()=>closed||keys?.size===0}
}
