/**
 * Shared pieces for loading item lists: a button that reads a file (PDF, Word, Excel, CSV, text) on the device,
 * and a preview of the list grouped by module, so you see how it was understood before saving.
 */
import { useRef, useState } from 'react'
import { groupBySection, parseItemList } from '../../domain/plans'
import { Button } from '../components'
import { FILE_ACCEPT, fileText } from '../fileText'
import { t, tn } from '../i18n'

/** "📄 Cargar desde un archivo": hands over the file's text, or shows why it couldn't be read. */
export function FileTextButton({ label, ariaLabel, onText }: { label: string; ariaLabel: string; onText: (text: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<string | null>(null)
  const read = async (file: File) => {
    setStatus(t('Leyendo {name}…', { name: file.name }))
    try {
      const r = await fileText(file)
      if ('text' in r) {
        setStatus(null)
        onText(r.text)
      } else {
        setStatus(
          r.error === 'empty'
            ? t('⚠️ El archivo no tiene texto (parece escaneado). Si es una foto, en el celular podés copiar el texto de la imagen y pegarlo acá.')
            : r.error === 'old-format'
              ? t('⚠️ Es un formato viejo de Office (.xls o .doc). Abrilo y guardalo como .xlsx, .docx o CSV, o copiá y pegá el contenido.')
              : t('⚠️ No puedo leer ese tipo de archivo. Usá PDF, Word, Excel, CSV o texto, o pegá el contenido.'),
        )
      }
    } catch {
      setStatus(t('⚠️ No pude leer el archivo. Probá pegando el texto.'))
    }
  }
  return (
    <div className="space-y-2">
      <input
        ref={ref}
        type="file"
        className="hidden"
        accept={FILE_ACCEPT}
        aria-label={ariaLabel}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void read(f)
          e.target.value = ''
        }}
      />
      <Button type="button" className="w-full" onClick={() => ref.current?.click()}>
        {label}
      </Button>
      {status && <p className="text-sm text-ink-soft dark:text-neutral-400">{status}</p>}
    </div>
  )
}

/** "Encontré 3 módulos y 12 ítems" and the list grouped by module. */
export function ListPreview({ text }: { text: string }) {
  const items = parseItemList(text)
  if (!items.length) return null
  const groups = groupBySection(items)
  const modules = new Set(items.flatMap((i) => (i.section ? [i.section] : []))).size
  const count = tn(items.length, '1 ítem', '{n} ítems')
  return (
    <div className="space-y-2 rounded-xl bg-paper p-3 text-sm dark:bg-neutral-900" aria-live="polite">
      <p>{modules ? t('Encontré {modules} y {items}.', { modules: tn(modules, '1 módulo', '{n} módulos'), items: count }) : t('Encontré {topics}.', { topics: count })}</p>
      <ul className="max-h-60 space-y-2 overflow-y-auto">
        {groups.map((g, i) => (
          <li key={i}>
            {g.section && <span className="block font-medium">{g.section}</span>}
            <span className="block text-ink-soft dark:text-neutral-400">{g.items.map((x) => x.title).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
