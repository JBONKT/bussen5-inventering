import { useEffect, useState } from 'react'
import { deletePhoto, getPhotosForObject, savePhoto } from '../lib/storage'
import type { PhotoRecord } from '../types'

interface Props {
  objectId: string
  photoIds: string[]
  onChange: (photoIds: string[]) => void
}

export function PhotoCapture({ objectId, photoIds, onChange }: Props) {
  const [photos, setPhotos] = useState<{ record: PhotoRecord; url: string }[]>([])

  useEffect(() => {
    let alive = true
    const urls: string[] = []
    void (async () => {
      const list = await getPhotosForObject(objectId)
      if (!alive) return
      const mapped = list.map((record) => {
        const url = URL.createObjectURL(record.blob)
        urls.push(url)
        return { record, url }
      })
      setPhotos(mapped)
    })()
    return () => {
      alive = false
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [objectId, photoIds])

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    const ids = [...photoIds]
    for (const file of Array.from(files)) {
      const rec = await savePhoto(objectId, file)
      ids.push(rec.id)
    }
    onChange(ids)
  }

  async function remove(id: string) {
    await deletePhoto(id)
    onChange(photoIds.filter((x) => x !== id))
  }

  return (
    <div className="field">
      <label>Foton</label>
      <div className="btn-row">
        <label className="btn primary file-btn">
          Kamera / fil
          <input
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            onChange={(e) => void onFiles(e.target.files)}
          />
        </label>
      </div>
      {photos.length > 0 && (
        <div className="photos" style={{ marginTop: '0.5rem' }}>
          {photos.map(({ record, url }) => (
            <figure key={record.id}>
              <img src={url} alt={record.caption || 'foto'} />
              <button type="button" className="rm" onClick={() => void remove(record.id)} aria-label="Ta bort">
                ×
              </button>
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}
