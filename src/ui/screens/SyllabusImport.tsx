/**
 * "Desde el programa": upload or paste a syllabus and get the plan's item list (units → topics),
 * plus the exam dates found in it to use as the deadline. All on the device, no AI service.
 */
import { useMemo, useState } from 'react'
import type { ISODate } from '../../domain/dates'
import { parseSyllabus, suggestedGranularity, syllabusToItems, topicCount, type Syllabus } from '../../domain/syllabus'
import { cx, Field, inputCls } from '../components'
import { FileTextButton } from './ListImport'
import { fmtDate } from '../format'
import { t, tn } from '../i18n'

export interface SyllabusResult {
  /** Item list for the plan ("Sección: ítem" lines), '' when nothing was found. */
  items: string
  name?: string
}

export function SyllabusImport({
  today,
  onChange,
  onPickDate,
  onEditList,
}: {
  today: ISODate
  onChange: (r: SyllabusResult) => void
  onPickDate: (date: ISODate) => void
  onEditList: (items: string) => void
}) {
  const [text, setText] = useState('')
  const [by, setBy] = useState<'topic' | 'unit' | null>(null)

  const syllabus: Syllabus = useMemo(() => parseSyllabus(text, today), [text, today])
  const mode = by ?? suggestedGranularity(syllabus)
  const units = syllabus.units.filter((u) => u.title).length
  const topics = topicCount(syllabus)

  const update = (nextText: string, nextBy = by) => {
    setText(nextText)
    const s = parseSyllabus(nextText, today)
    onChange({ items: syllabusToItems(s, nextBy ?? suggestedGranularity(s)), name: s.name })
  }

  return (
    <div className="space-y-3">
      <FileTextButton label={t('📄 Subir el programa (PDF, Word, Excel, CSV o texto)')} ariaLabel={t('Archivo del programa')} onText={(s) => update(s)} />
      <Field label={t('O pegá el texto del programa')}>
        <textarea
          className={cx(inputCls, 'min-h-32 text-sm')}
          value={text}
          onChange={(e) => update(e.target.value)}
          placeholder={'Unidad 1: Números reales\nIntervalos. Valor absoluto.\nUnidad 2: Funciones\n…'}
        />
      </Field>

      {text.trim() && (
        <div className="space-y-3 rounded-xl bg-paper p-3 text-sm dark:bg-neutral-900" aria-live="polite">
          {topics === 0 ? (
            <p>{t('No encontré unidades ni temas. Probá pegando solo la parte de contenidos, o usá «Pegar la lista».')}</p>
          ) : (
            <>
              <p>
                {units
                  ? t('Encontré {units} y {topics}.', {
                      units: tn(units, '1 unidad', '{n} unidades'),
                      topics: tn(topics, '1 tema', '{n} temas'),
                    })
                  : t('Encontré {topics}.', { topics: tn(topics, '1 tema', '{n} temas') })}
              </p>
              {units > 0 && (
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 dark:bg-neutral-800">
                  {(
                    [
                      ['topic', t('Una tarea por tema ({n})', { n: topics })],
                      ['unit', t('Una por unidad ({n})', { n: units })],
                    ] as const
                  ).map(([v, label]) => (
                    <button
                      type="button"
                      key={v}
                      aria-pressed={mode === v}
                      onClick={() => {
                        setBy(v)
                        update(text, v)
                      }}
                      className={cx('min-h-10 rounded-lg px-2 text-sm', mode === v ? 'bg-primary/25 font-medium' : 'text-ink-soft dark:text-neutral-400')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <ul className="max-h-60 space-y-2 overflow-y-auto">
                {syllabus.units.map((u, i) => (
                  <li key={i}>
                    {u.title && <span className="block font-medium">{u.title}</span>}
                    {mode === 'topic' && u.topics.length > 0 && (
                      <span className="block text-ink-soft dark:text-neutral-400">{u.topics.join(' · ')}</span>
                    )}
                  </li>
                ))}
              </ul>
              <button type="button" className="text-sm underline" onClick={() => onEditList(syllabusToItems(syllabus, mode))}>
                {t('✏️ Corregir la lista a mano')}
              </button>
            </>
          )}
          {syllabus.dates.length > 0 && (
            <div>
              <span className="mb-1 block">{t('📅 Fechas que encontré (tocá una para usarla como fecha límite):')}</span>
              <div className="flex flex-wrap gap-2">
                {syllabus.dates.map((d) => (
                  <button
                    type="button"
                    key={d.date + d.label}
                    className="min-h-10 rounded-xl bg-white px-3 dark:bg-neutral-800"
                    onClick={() => onPickDate(d.date)}
                  >
                    {d.label} · {fmtDate(d.date)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
