const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('valve-tracker-web', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('data')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(new Error('Нет доступа к локальному хранилищу браузера.'))
})

export async function read<T>(key: string): Promise<T | undefined> {
  const db = await database
  return new Promise((resolve, reject) => {
    const request = db.transaction('data').objectStore('data').get(key)
    request.onsuccess = () => resolve(request.result as T | undefined)
    request.onerror = () => reject(request.error)
  })
}

export async function list<T>(prefix: string): Promise<T[]> {
  const db = await database
  return new Promise((resolve, reject) => {
    const range = IDBKeyRange.bound(prefix, prefix + '\uffff')
    const request = db.transaction('data').objectStore('data').getAll(range)
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

export async function change<T>(key: string, update: (old: T | undefined) => T): Promise<T> {
  const db = await database
  return new Promise((resolve, reject) => {
    const tx = db.transaction('data', 'readwrite')
    const store = tx.objectStore('data')
    const request = store.get(key)
    let value: T
    request.onsuccess = () => {
      try {
        value = update(request.result as T | undefined)
        store.put(value, key)
      } catch (error) { tx.abort(); reject(error) }
    }
    tx.oncomplete = () => resolve(value)
    tx.onabort = () => reject(tx.error ?? new Error('Не удалось сохранить локальные данные.'))
    tx.onerror = () => reject(tx.error)
  })
}

export const write = <T>(key: string, value: T) => change<T>(key, () => value)

export async function remove(key: string) {
  const db = await database
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('data', 'readwrite')
    tx.objectStore('data').delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function removePrefix(prefix: string) {
  const db = await database
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('data', 'readwrite')
    tx.objectStore('data').delete(IDBKeyRange.bound(prefix, prefix + '\uffff'))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
