(function(root){
  'use strict';
  function sentences(text, final=false){
    const ready=[]; let start=0;
    const pattern=/[.!?]["')]*(?=\s)/g; let match;
    while((match=pattern.exec(text))){
      const piece=text.slice(start,match.index+match[0].length);
      if(/\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc)\.$/i.test(piece.trim()))continue;
      ready.push(piece.trim());start=pattern.lastIndex;
    }
    let rest=text.slice(start).trimStart();
    while(rest.length>220){let cut=rest.lastIndexOf(' ',180);if(cut<40)break;ready.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trimStart();}
    if(final && rest.trim()){ready.push(rest.trim());rest='';}
    return {ready:ready.filter(Boolean),rest};
  }
  function history(previous,question){
    const result=[...previous,{role:'user',content:question.slice(0,4000)}];
    const size=()=>result.reduce((sum,m)=>sum+m.content.length,0);
    while(result.length>1 && (result.length>19 || size()>6500))result.splice(0,2);
    return result;
  }
  class TurnBuffer {
    constructor(){this.parts=[];this.seen=new Set();this.interim='';}
    add(index,text,final){
      if(final){if(!this.seen.has(index)){this.parts.push(text.trim());this.seen.add(index);}this.interim='';}
      else this.interim=text.trim();
    }
    preview(){return [...this.parts,this.interim].filter(Boolean).join(' ');}
    newSession(){this.seen.clear();this.interim='';}
    flush(){const text=this.parts.filter(Boolean).join(' ');this.parts=[];this.interim='';return text;}
    clear(){this.parts=[];this.interim='';this.seen.clear();}
  }
  const api={sentences,history,TurnBuffer};
  if(typeof module!=='undefined' && module.exports)module.exports=api;
  else root.EnderStream=api;
})(typeof window!=='undefined'?window:globalThis);
