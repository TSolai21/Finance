'use client'

import { useEffect, useState } from 'react'
import { type Attachment, imageTypes, isPrivate, resolveAttachment, validateFile } from '@/lib/attachments'

export function AttachmentField({ label, value, onChange, documents = false }: {
  label: string, value: Attachment, onChange: (value: Attachment) => void, documents?: boolean
}) {
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (typeof value === 'string' || !value.type.startsWith('image/')) return
    const url = URL.createObjectURL(value)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [value])
  return <div className="min-w-0 space-y-2 text-xs">
    <label className="block font-semibold">{label}
      <input className="block w-full mt-2 text-xs file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:px-3 file:py-2"
        type="file" accept={imageTypes + (documents ? ',application/pdf' : '')}
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          try {
            validateFile(file, documents)
            setError('')
            onChange(file)
          } catch (e) { setError((e as Error).message) }
        }} />
    </label>
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    {typeof value === 'string' ? <>
      <p>JPG, PNG or WebP up to 15 MB{documents && ' · PDF up to 5 MB'}</p>
      <details open={value ? true : undefined}><summary className="cursor-pointer">Use an existing link</summary>
        <input type="url" aria-label={label + ' link'} className="w-full rounded-lg border p-2" placeholder="https://" value={value}
          onChange={event => { setError(''); onChange(event.target.value) }} />
      </details>
    </> : <div className="flex items-center gap-2">
      {preview && value.type.startsWith('image/') && <img src={preview} alt={label} className="h-12 w-12 rounded-lg object-cover" />}
      <span className="truncate">{value.name}</span>
      <button type="button" className="text-rose-600 p-2" onClick={() => { onChange(''); setError('') }}>Remove</button>
    </div>}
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
