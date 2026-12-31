'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Camera, Check, Expand, ExternalLink, FileText, ImagePlus, Link2, RefreshCw, Trash2, Upload, X } from 'lucide-react'
import { type Attachment, imageTypes, isPrivate, resolveAttachment, validateFile } from '@/lib/attachments'
import './attachment.css'

export function AttachmentField({ label, value, onChange, documents = false }: {
  label: string, value: Attachment, onChange: (value: Attachment) => void, documents?: boolean
}) {
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const viewer = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [link, setLink] = useState(typeof value === 'string' && !!value)
  const [preview, setPreview] = useState<{file: File, url: string}>()
  const file = typeof value === 'string' ? null : value
  const pdf = file?.type === 'application/pdf'
  const url = preview && preview.file === file ? preview.url : ''
  const [expanded, setExpanded] = useState(false)
  const title = label.replace(' (optional)', '')
  const accept = imageTypes + (documents ? ',application/pdf' : '')

  useEffect(() => {
    if (!file) { setPreview(undefined); return }
    const url = URL.createObjectURL(file)
    setPreview({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])

  function choose(files: FileList | null) {
    if (!files?.length) return
    try {
      if (files.length !== 1) throw new Error('Choose one file at a time.')
      validateFile(files[0], documents)
      setLink(false)
      setError('')
      onChange(files[0])
    } catch (e) { setError((e as Error).message) }
  }
  function reset() {
    onChange('')
    setLink(false)
    setError('')
  }
  return <div className="ram-upload" role="group" aria-labelledby={id} data-drag={drag}
    onDragOver={e => { e.preventDefault(); setDrag(true) }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false) }}
    onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files) }}>
    <input hidden type="file" ref={picker} accept={accept} aria-label={title}
      onChange={e => { choose(e.target.files); e.target.value = '' }} />
    <input hidden type="file" ref={camera} accept={imageTypes} capture="environment" aria-label={'Photograph ' + title}
      onChange={e => { choose(e.target.files); e.target.value = '' }} />
    <div className="ru-heading"><strong id={id}>{title}</strong>
      {file ? <span className="ru-ready"><Check size={14}/> Selected</span> :
        label !== title && <span>Optional</span>}
    </div>
    {file ? <div className="ru-selected">
      <button className="ru-preview" type="button" disabled={!url} aria-label={'Preview ' + title}
        onClick={() => { setExpanded(true); viewer.current?.showModal() }}>
        {pdf ? <span className="ru-pdf"><FileText size={38}/>PDF</span> :
          url && <img src={url} alt={title} onError={() => setError('Cannot read this image. Please replace it.')} />}
        <span className="ru-expand"><Expand size={14}/> Preview</span>
      </button>
      <div className="ru-info"><span title={file.name}>{file.name}</span>
        <small>{file.size >= 1048576 ? (file.size/1048576).toFixed(1)+' MB' : Math.ceil(file.size/1024)+' KB'}</small>
      </div>
      <div className="ru-actions">
        <button type="button" onClick={() => picker.current?.click()}><RefreshCw/>Replace</button>
        <button type="button" className="ru-remove" onClick={reset}><Trash2/>Remove</button>
      </div>
      <dialog ref={viewer} aria-label={title + ' preview'} onClose={() => setExpanded(false)}
        onClick={e => { if (e.target === e.currentTarget) viewer.current?.close() }}>
        <div className="ru-view">
          <div className="ru-heading"><strong>{file.name}</strong>
            <button type="button" aria-label="Close preview" onClick={() => viewer.current?.close()}><X/></button>
          </div>
          {expanded && (pdf ? <>
            <object type="application/pdf" data={url} aria-label={title}>Open the PDF in your device viewer.</object>
            <a href={url} target="_blank" rel="noreferrer">Open PDF <ExternalLink size={16}/></a>
          </> : <img src={url} alt={title} />)}
        </div>
      </dialog>
    </div> : link ? <div className="ru-link">
      <input type="url" aria-label={title + ' link'} placeholder="https://" value={typeof value === 'string' ? value : ''}
        onChange={e => { setError(''); onChange(e.target.value) }} />
      <div className="ru-actions">
        {typeof value === 'string' && /^https?:\/\//i.test(value) && <a href={value} target="_blank" rel="noreferrer"><ExternalLink/>Open link</a>}
        <button type="button" onClick={reset}>{value ? 'Remove link' : 'Back to upload'}</button>
      </div>
    </div> : <div className="ru-empty">
      <button type="button" className="ru-drop" onClick={() => picker.current?.click()}>
        <span className="ru-art">{documents ? <FileText/> : <ImagePlus/>}<i><Upload/></i></span>
        <strong>{documents ? 'Choose a file' : 'Choose a photo'}<span> or drop it here</span></strong>
        <small>JPG, PNG, WebP · 15 MB max{documents && ' · PDF up to 5 MB'}</small>
      </button>
      <div className="ru-actions">
        <button type="button" onClick={() => camera.current?.click()}><Camera/>Take photo</button>
        <button type="button" onClick={() => { setLink(true); setError('') }}><Link2/>Use link</button>
      </div>
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>
}

export function AttachmentLink({ value, label }: { value?: string | null, label: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!value) return null
  const style = 'inline-flex items-center rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700'
  if (!isPrivate(value)) return /^https?:\/\//i.test(value)
    ? <a className={style} href={value} target="_blank" rel="noreferrer">{label} ↗</a> : null
  return <>
    <button className={style} type="button" disabled={busy} onClick={async () => {
      const tab = window.open('about:blank', '_blank')
      if (tab) tab.opener = null
      setBusy(true)
      setError('')
      try {
        const url = await resolveAttachment(value)
        if (!url) throw new Error()
        if (tab) tab.location.replace(url)
        else window.location.assign(url)
      } catch {
        tab?.close()
        setError('Could not open file. Check your access and retry.')
      } finally { setBusy(false) }
    }}>{busy ? 'Opening…' : label + ' ↗'}</button>
    {error && <span role="alert">{error}</span>}
  </>
}
