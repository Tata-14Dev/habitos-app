import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createPlan } from '../../data/repo'
import type { Plan } from '../../data/types'
import { unitFor } from '../../domain/units'
import { daysBeforeDeadline } from '../../domain/completion'
import { formatAmount } from '../../domain/progress'
import { Button, Card, Empty, ProgressBar, SectionTitle, Sheet } from '../components'
import { usePlanItems, usePlans, useToday } from '../hooks'
import { usePlanModel } from '../usePlanModel'
import { AmountSummary } from './AmountPlan'
import { CurrentLine } from './CurrentLine'
import { PlanForm } from './PlanForm'
import { finishedText, fmtDate, standingText } from '../format'
import { t } from '../i18n'

export function PlansScreen() {
  const plans = usePlans()
  const [creating, setCreating] = useState(false)
  const active = (plans ?? []).filter((p) => !p.completedOn)
  // Most recently finished first.
  const completed = (plans ?? []).filter((p) => p.completedOn).sort((a, b) => b.completedOn!.localeCompare(a.completedOn!))
  const navigate = useNavigate()

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between pt-2">
        <h1 className="text-2xl font-semibold text-brand">{t('Planes')}</h1>
        <Button variant="primary" onClick={() => setCreating(true)}>
          {t('+ Nuevo')}
        </Button>
      </header>

      {active.length ? (
        active.map((p) => <PlanCard key={p.id} plan={p} />)
      ) : (
        <Card>
          <Empty>{completed.length ? t('No tenés planes en curso.') : t('Todavía no tenés planes.')}</Empty>
        </Card>
      )}

      {completed.length > 0 && (
        <Card>
          <SectionTitle right={<span className="text-sm">{completed.length}</span>}>{t('🏆 Completados')}</SectionTitle>
          <ul className="space-y-2">
            {completed.map((p) => (
              <CompletedPlan key={p.id} plan={p} />
            ))}
          </ul>
        </Card>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title={t('Nuevo plan')}>
        <PlanForm
          submitLabel={t('Crear plan')}
          onSubmit={async (v) => {
            const plan = await createPlan(v)
            setCreating(false)
            navigate(`/planes/${plan.id}`)
          }}
        />
      </Sheet>
    </div>
  )
}

function PlanCard({ plan }: { plan: Plan }) {
  const today = useToday()
  return (
    <Link to={`/planes/${plan.id}`} className="block">
      <Card>
        <SectionTitle right={<span className="text-sm">{t('límite {date}', { date: fmtDate(plan.deadline, false) })}</span>}>{plan.name}</SectionTitle>
        {plan.kind === 'amount' ? <AmountSummary plan={plan} today={today} /> : <ItemsSummary plan={plan} today={today} />}
      </Card>
    </Link>
  )
}

function ItemsSummary({ plan, today }: { plan: Plan; today: string }) {
  const items = usePlanItems(plan.id)
  const model = usePlanModel(plan, items, today)
  return (
    <>
        <div className="mb-1 flex justify-between gap-3 text-sm">
          <span>
            {model?.doneCount ?? 0}/{model?.total ?? 0} {unitFor(model?.total ?? 0, plan.unit ?? t('hechos'))}
          </span>
          {model?.standing && <span className="text-right">{standingText(model.standing, plan.unit ?? t('ítems'))}</span>}
        </div>
        <ProgressBar value={model?.total ? model.doneCount / model.total : null} />
        {items && <CurrentLine items={items} />}
    </>
  )
}

/** A finished plan in "Completados": when, how much, and how it went against the deadline. */
function CompletedPlan({ plan }: { plan: Plan }) {
  const isAmount = plan.kind === 'amount'
  const items = usePlanItems(isAmount ? undefined : plan.id)
  const total = isAmount ? (plan.target ?? 0) : (items?.length ?? 0)
  const amount = isAmount ? formatAmount(total, plan.unit) : `${total} ${unitFor(total, plan.unit ?? t('ítems'))}`
  return (
    <li>
      <Link to={`/planes/${plan.id}`} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5 dark:bg-neutral-900">
        <span className="text-2xl" aria-hidden>
          🏆
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{plan.name}</span>
          <span className="block text-xs text-ink-soft dark:text-neutral-400">
            {t('Terminado el {date}', { date: fmtDate(plan.completedOn!) })} · {amount}
          </span>
          <span className="block text-xs text-ink-soft dark:text-neutral-400">{finishedText(daysBeforeDeadline(plan.completedOn!, plan.deadline))}</span>
        </span>
      </Link>
    </li>
  )
}
