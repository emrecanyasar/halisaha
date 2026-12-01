/** Kırpılmış resmi tarayıcı (demo) modunda saklamak için veri adresine çevirir */
export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('Resim okunamadı.'))
    r.readAsDataURL(blob)
  })
