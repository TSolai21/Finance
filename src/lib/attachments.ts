import { supabase } from './supabase'

export type Attachment = File | string
const bucket = 'Ram files'
const prefix = 'supabase://Ram%20files/'
const maxSize = 5 * 1024 * 1024
export const isPrivate = (value: string) => value.startsWith(prefix)
export const imageTypes = 'image/jpeg,image/png,image/webp'

export function validateFile(file: File, documents: boolean) {
  const pdf = file.type === 'application/pdf'
  if (!(pdf ? documents : imageTypes.split(',').includes(file.type)))
    throw new Error('Unsupported file type.')
  if (!file.size || file.size > (pdf ? maxSize : 15 * 1024 * 1024))
    throw new Error(pdf ? 'Choose a PDF up to 5 MB.' : 'Choose an image up to 15 MB.')
}

async function prepare(file: File) {
  validateFile(file, true)
  if (file.type === 'application/pdf') {
    if (await file.slice(0, 5).text() !== '%PDF-') throw new Error('Invalid PDF.')
    return file
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Cannot read this image. Choose a different file.')
  })
  try {
    const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Image processing unavailable.')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.86))
    if (!blob || blob.size > maxSize) throw new Error('Choose a smaller image.')
    return blob
  } finally {
    image.close()
  }
}

export async function resolveAttachment(value: string) {
  if (!isPrivate(value)) return /^https?:\/\//i.test(value) ? value : ''
  const path = value.slice(prefix.length)
  if (!/^ram-v2\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(webp|png|pdf)$/.test(path)) return ''
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 120)
  if (error) throw new Error('Unable to open this file. Check access and try again.')
  return data.signedUrl
}

// Only persist stable references. The form keeps File objects in memory until save.
export async function withAttachments<T extends Record<string, Attachment>, R>(
  fields: T, save: (refs: Record<keyof T, string | null>) => Promise<R>
) {
  const refs = {} as Record<keyof T, string | null>
  const uploaded: string[] = []
  let userId = ''
  try {
    for (const key in fields) {
      const value = fields[key]
      if (typeof value === 'string') {
        const url = value.trim()
        if (url && !/^https?:\/\//i.test(url)) throw new Error('Enter a valid web link or choose a file.')
        refs[key] = url || null
        continue
      }
      if (!userId) {
        const { data } = await supabase.auth.getUser()
        if (!data.user) throw new Error('Please sign in again to upload files.')
        const ready = await supabase.rpc("ram_upload_ready")
        if (ready.error || ready.data !== true) throw new Error("Private uploads are unavailable. Check storage setup and staff access.")
        userId = data.user.id
      }
      const blob = await prepare(value)
      const ext = blob.type === 'application/pdf' ? 'pdf' : blob.type === 'image/png' ? 'png' : 'webp'
      const path = 'ram-v2/' + userId + '/' + crypto.randomUUID() + '.' + ext
      const { error } = await supabase.storage.from(bucket).upload(path, blob, {
        contentType: blob.type, cacheControl: '0', upsert: false
      })
      if (error) throw new Error('Upload failed. Check your connection and storage access, then retry.')
      uploaded.push(path)
      refs[key] = prefix + path
    }
    return await save(refs)
  } catch (error) {
    // The bucket only allows removal of unlinked files owned by the caller.
    if (uploaded.length) await supabase.storage.from(bucket).remove(uploaded).catch(() => undefined)
    throw error
  }
}
