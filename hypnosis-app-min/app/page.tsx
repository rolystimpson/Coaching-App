'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { v4 as uuid } from 'uuid'
import { get, set, del } from 'idb-keyval'

type BaseItem = { id:string; title:string; description?:string; category?:string; favourite?:boolean; createdAt:number; updatedAt:number }
type AudioItem = BaseItem & { kind:'audio'; blobKey:string }
type PdfItem = BaseItem & { kind:'pdf'; blobKey:string }
type Item = AudioItem | PdfItem

const INDEX_KEY = 'library:index:v1'
const BLOB_PREFIX = 'library:blob:'
const ITEM_PREFIX = 'library:item:'

async function loadIndex():Promise<string[]> { return (await get(INDEX_KEY)) || [] }
async function saveIndex(ids:string[]){ await set(INDEX_KEY, ids) }
async function saveItem(item:Item){ await set(ITEM_PREFIX + item.id, item) }
async function loadItem(id:string):Promise<Item|undefined>{ return await get(ITEM_PREFIX + id) }
async function saveBlob(id:string, blob:Blob){ await set(BLOB_PREFIX + id, blob) }
async function loadBlobUrl(id:string){ const blob:Blob|undefined = await get(BLOB_PREFIX + id); if(!blob) return; return URL.createObjectURL(blob) }
async function deleteItemAll(id:string){ await del(ITEM_PREFIX + id); await del(BLOB_PREFIX + id); const idx = await loadIndex(); await saveIndex(idx.filter(x=>x!==id)) }

export default function Page(){
  const [items,setItems]=useState<Item[]>([])
  const [query,setQuery]=useState('')
  const [active,setActive]=useState<Item|null>(null)
  const [playerOpen,setPlayerOpen]=useState(false)
  const [currentUrl,setCurrentUrl]=useState<string|undefined>()
  const audioRef = useRef<HTMLAudioElement|null>(null)
  const [isPlaying,setIsPlaying]=useState(false)
  const [progress,setProgress]=useState(0)

  useEffect(()=>{(async()=>{
    const ids=await loadIndex(); const res:Item[]=[]
    for(const id of ids){ const it=await loadItem(id); if(it) res.push(it) }
    setItems(res.sort((a,b)=>b.updatedAt-a.updatedAt))
  })()},[])

  useEffect(()=>()=>{ if(currentUrl) URL.revokeObjectURL(currentUrl) },[currentUrl])

  const filtered = useMemo(()=>{
    const q=query.toLowerCase()
    return items.filter(i=>[i.title,i.description||'',i.category||''].join('\n').toLowerCase().includes(q))
  },[items,query])

  async function handleUpload(file:File){
    const id=uuid()
    const base:BaseItem={ id, title:file.name.replace(/\.[^.]+$/,''), favourite:false, createdAt:Date.now(), updatedAt:Date.now() }
    const isAudio = /(mp3|m4a|wav)$/i.test(file.name)
    const isPdf = /pdf$/i.test(file.name)
    if(!isAudio && !isPdf){ alert('Upload MP3/M4A/WAV or PDF only'); return }
    const item:Item = isAudio ? { ...(base as BaseItem), kind:'audio', blobKey:BLOB_PREFIX+id } : { ...(base as BaseItem), kind:'pdf', blobKey:BLOB_PREFIX+id }
    await saveBlob(id,file); await saveItem(item)
    const idx=await loadIndex(); await saveIndex([id,...idx])
    setItems(prev=>[item,...prev])
  }

  async function openItem(it:Item){
    const url=await loadBlobUrl(it.id); if(!url){ alert('File blob missing'); return }
    setCurrentUrl(prev=>{ if(prev) URL.revokeObjectURL(prev); return url })
    setActive(it); setPlayerOpen(true)
    if(it.kind==='audio'){ setTimeout(()=>audioRef.current?.play().catch(()=>{}),50) }
  }

  async function removeItem(id:string){
    await deleteItemAll(id)
    setItems(prev=>prev.filter(x=>x.id!==id))
    if(active?.id===id){ setActive(null); setPlayerOpen(false); setCurrentUrl(undefined) }
  }

  async function toggleFav(id:string){
    const it=await loadItem(id); if(!it) return
    const updated={...it,favourite:!it.favourite,updatedAt:Date.now()} as Item
    await saveItem(updated)
    setItems(prev=>prev.map(x=>x.id===id?updated:x))
  }

  const onTime = ()=>{
    const a=audioRef.current; if(!a) return
    const pct=(a.currentTime/((a.duration||1)))*100
    setProgress(isFinite(pct)?pct:0)
  }
  const seek=(e:any)=>{
    const a=audioRef.current; if(!a) return
    const pct=Number(e.target.value); a.currentTime=(pct/100)*(a.duration||0)
  }

  return (
    <div className="container">
      <h1 style={{fontSize:24, marginBottom:6}}>Rollo Hypnosis</h1>
      <p className="muted" style={{marginBottom:16}}>Local-first library for your audios & PDFs (saved privately in your browser)</p>

      <div className="card" style={{marginBottom:16}}>
        <div className="row" style={{justifyContent:'space-between'}}>
          <div className="row" style={{gap:8}}>
            <input className="input" placeholder="Search…" value={query} onChange={e=>setQuery(e.target.value)} style={{width:260}}/>
            <label className="btn">
              <input type="file" accept="audio/*,application/pdf" multiple style={{display:'none'}}
                     onChange={e=>{ const files = Array.from(e.target.files||[]); files.forEach(f=>handleUpload(f)); (e.target as HTMLInputElement).value='' }}/>
              Upload
            </label>
          </div>
          <span className="pill">{items.length} item(s)</span>
        </div>
      </div>

      {!filtered.length ? (
        <div className="card">No items yet. Use the Upload button above.</div>
      ) : (
        <div className="grid">
          {filtered.map(it=> (
            <div key={it.id} className="item">
              <div className="row" style={{justifyContent:'space-between'}}>
                <strong style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth:180}}>{it.title}</strong>
                <div className="row">
                  <button className="btn" onClick={()=>openItem(it)}>{it.kind==='audio'?'Play':'Open'}</button>
                  <button className="btn" onClick={()=>toggleFav(it.id)}>{it.favourite?'★ Fav':'☆ Fav'}</button>
                  <button className="btn" onClick={()=>removeItem(it.id)}>Delete</button>
                </div>
              </div>
              <div className="muted">{it.kind==='audio'?'Audio':'PDF'}</div>
            </div>
          ))}
        </div>
      )}

      {playerOpen && active && (
        <div className="overlay" onClick={()=>setPlayerOpen(false)}>
          <div className="sheet" onClick={(e)=>e.stopPropagation()}>
            <div className="row" style={{justifyContent:'space-between'}}>
              <div>
                <h3 style={{margin:'4px 0'}}>{active.title}</h3>
                <div className="muted">{active.kind==='audio'?'Audio':'PDF'}</div>
              </div>
              <button className="btn" onClick={()=>setPlayerOpen(false)}>Close</button>
            </div>

            {active.kind==='audio' ? (
              <div style={{marginTop:12}}>
                {currentUrl ? <audio ref={audioRef} src={currentUrl} onTimeUpdate={onTime} onPlay={()=>setIsPlaying(true)} onPause={()=>setIsPlaying(false)} controls style={{width:'100%'}}/> : <div>Loading…</div>}
                <input type="range" min={0} max={100} value={progress} onChange={seek} style={{width:'100%', marginTop:8}}/>
              </div>
            ) : (
              <div style={{marginTop:12, height:'70vh'}}>
                {currentUrl ? <iframe title="PDF" src={currentUrl} style={{width:'100%', height:'100%'}}/> : <div>Loading…</div>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
