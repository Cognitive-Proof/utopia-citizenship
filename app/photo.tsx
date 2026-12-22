'use client'

import { useEffect, useRef, useState } from 'react'

const WIDTH = 240
const HEIGHT = 320 // the card's 3:4
const SAMPLES = ['/portraits/female.jpg', '/portraits/male.jpg']

/** A picture cut to 3:4 from its centre, as a small JPEG data URI. */
function toCardPhoto(source: CanvasImageSource, width: number, height: number): string {
  const scale = Math.min(width / WIDTH, height / HEIGHT)
  const [w, h] = [WIDTH * scale, HEIGHT * scale]
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const draw = canvas.getContext('2d')!
  // A see-through PNG would turn black
  draw.fillStyle = '#fff'
  draw.fillRect(0, 0, WIDTH, HEIGHT)
  draw.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, 0, 0, WIDTH, HEIGHT)
  // The office takes 60,000 characters: a busy picture gets a lower quality
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const uri = canvas.toDataURL('image/jpeg', quality)
    if (uri.length <= 60_000) return uri
  }
  return canvas.toDataURL('image/jpeg', 0.2)
}

export async function samplePhoto(index: number) {
  const bitmap = await createImageBitmap(await (await fetch(SAMPLES[index % SAMPLES.length]!)).blob())
  return toCardPhoto(bitmap, bitmap.width, bitmap.height)
}

/** The card's photo: taken with the camera, chosen from a file, or a sample. */
export function PhotoPicker({ photo, onPhoto }: { photo: string; onPhoto: (photo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream
    // The camera goes off with the picker, too
    return () => stream?.getTracks().forEach((track) => track.stop())
  }, [stream])

  async function openCamera() {
    setError(null)
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } }))
    } catch {
      setError('We can’t use your camera. Allow it in your browser, or choose a photo instead.')
    }
  }
  function take() {
    const v = video.current
    if (!v?.videoWidth) return
    onPhoto(toCardPhoto(v, v.videoWidth, v.videoHeight))
    setStream(null)
  }
  async function choose(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const bitmap = await createImageBitmap(file)
      onPhoto(toCardPhoto(bitmap, bitmap.width, bitmap.height))
      setStream(null)
    } catch {
      setError('We can’t read that file. Choose a JPEG or PNG photo.')
    }
  }

  return (
    <>
      <div className="photo-pick">
        {stream ? <video ref={video} autoPlay playsInline muted /> : photo ? <img src={photo} alt="Your card photo" /> : <div className="photo-none" />}
        <div className="photo-actions">
          {stream ? (
            <>
              <button type="button" className="button" onClick={take}>
                Take photo
              </button>
              <button type="button" className="button button-ghost" onClick={() => setStream(null)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" className="button button-ghost" onClick={openCamera}>
                Use camera
              </button>
              <label className="button button-ghost" style={{ flex: 'none', flexDirection: 'row', margin: 0 }}>
                Choose a photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => {
                    void choose(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {SAMPLES.map((src, i) => (
                <button type="button" key={src} className="photo-sample" title="Use this sample photo" onClick={async () => onPhoto(await samplePhoto(i))}>
                  <img src={src} alt={`Sample photo ${i + 1}`} />
                </button>
              ))}
            </>
          )}
          <p className="small">This photo goes on your card. Only you decide who sees it.</p>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
    </>
  )
}
