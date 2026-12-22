'use strict';
// Small conditional-record host for tests exercising another feature alongside
// the shipped automatic snapshot module. Never shares records with notes/manual.
module.exports = function automaticIndex(){
  const rows=new Map();
  const key=(b,id)=>JSON.stringify([b,id]);
  return {
    async get(b,id){return structuredClone(rows.get(key(b,id))||null);},
    async snapshot(b){return {rows:structuredClone([...rows.values()].filter(r=>!b||r.bucket===b))};},
    async batch(changes,opts){
      if(!opts?.onlineOnly||changes.length!==1)throw Error('expected single online CAS');
      const r=structuredClone(changes[0]),k=key(r.bucket,r.id);
      if(r.version!==(rows.get(k)?.version||0))throw Error('record_conflict');
      r.version++;rows.set(k,r);return {rows:[{bucket:r.bucket,id:r.id,version:r.version}]};
    }
  };
};
