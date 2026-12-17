function varintReader(bytes,offset=0){
  let cursor=offset;
  const read=()=>{
    let n=0,factor=1,byte;
    do {byte=bytes[cursor++];n+=(byte&127)*factor;factor*=128;}while(byte>=128);
    return n;
  };
  read.position=()=>cursor;
  return read;
}

const signed=n=>n%2?-(n+1)/2:n/2;

export function expandPlacementRows(data,count,scales,tails){
  const read=varintReader(Uint8Array.from(atob(data),c=>c.charCodeAt(0)));
  const rows=Array.from({length:count},()=>[]);
  for(const [index,scale] of scales.entries()){
    let previous=0;
    for(const row of rows){
      const value=read();
      if(!scale){
        if(value)row[index]=value-1;
      }else if(value===0){
        row[index]=-0;previous=0;
      }else{
        previous+=signed(value-1);
        row[index]=previous/scale;
      }
    }
  }
  if(tails)for(const [row,tail] of Object.entries(tails))rows[row].push(...tail);
  return rows;
}

const packedPaths=data=>['path-deltas-1','path-deltas-2','path-deltas-3','path-deltas-4'].includes(data?.encoding);

function joinPathPlanes(encoded){
  const read=varintReader(encoded),widths=[read(),read(),read(),read()],start=read.position();
  const next=[start];
  for(const width of widths)next.push(next.at(-1)+width);
  const bytes=new Uint8Array(encoded.length-start);
  let index=0;
  for(let i=0;i<widths[0];i++){
    let plane=0,byte;
    do{byte=encoded[next[plane++]++];bytes[index++]=byte;}while(byte&128);
  }
  return bytes;
}

function joinPathColumns(encoded){
  const read=varintReader(encoded),sizes=Array.from({length:5},read);
  let start=read.position();
  const columns=sizes.map(size=>{
    const column=joinPathPlanes(encoded.subarray(start,start+size));
    start+=size;
    return column;
  });
  const stream=new Uint8Array(columns.reduce((length,column)=>length+column.length,0));
  const cursors=columns.map(()=>0);
  let end=0;
  function copy(index){
    let value=0,factor=1,byte;
    do{
      byte=columns[index][cursors[index]++];stream[end++]=byte;
      value+=(byte&127)*factor;factor*=128;
    }while(byte&128);
    return value;
  }
  while(cursors[0]<columns[0].length){
    const count=Math.floor(copy(0)/4);
    copy(1);copy(2);
    for(let i=1;i<count;i++){copy(3);copy(4);}
  }
  return stream;
}

// New paths follow traversal order. Repeated paths refer to an existing offset and decode independently.
export function expandMap(data,packed){
  if(!packedPaths(data))return data;
  const encoded=packed??Uint8Array.from(atob(data.bytes),c=>c.charCodeAt(0));
  const bytes=data.encoding==='path-deltas-4'?joinPathColumns(encoded):data.encoding==='path-deltas-3'?joinPathPlanes(encoded):encoded;
  let nextOffset=0;
  function path(offset,sequential=false){
    const read=varintReader(bytes,offset);
    const header=read(),count=Math.floor(header/4),scale=10**(header%4),coords=new Array(count);
    let x=0,z=0;
    for(let i=0;i<count;i++){x+=signed(read());z+=signed(read());coords[i]=[x/scale,z/scale];}
    if(sequential)nextOffset=read.position();
    return coords;
  }
  function walk(value){
    if(typeof value==='string'){
      if(value.startsWith('~~'))return value.slice(1);
      if(data.encoding!=='path-deltas-1'&&value==='~p')return path(nextOffset,true);
      return value.startsWith('~p')?path(parseInt(value.slice(2),16)):value;
    }
    if(Array.isArray(value)){for(let i=0;i<value.length;i++)value[i]=walk(value[i]);}
    else if(value&&typeof value==='object'){for(const key of Object.keys(value))value[key]=walk(value[key]);}
    return value;
  }
  return walk(data.data);
}

export async function loadMap(data){
  if(!packedPaths(data)||!data.pathFile)return expandMap(data);
  const url=new URL('./assets/'+data.pathFile,import.meta.url);
  const response=await fetch(url);
  if(!response.ok)throw Error('街区道路坐标加载失败');
  return expandMap(data,new Uint8Array(await response.arrayBuffer()));
}
