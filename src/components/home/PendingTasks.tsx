import { Link } from 'react-router-dom'
import type { Task, TaskKind } from '../../lib/home'
import { Icon } from '../ui'

const ICON: Record<TaskKind, string> = {
  vote: 'vote',
  goals: 'ball',
  attendance: 'clock',
  approveGoals: 'check',
  joinRequests: 'users',
}

/** Kullanıcının yapması gereken işler; her satır ilgili sayfaya gider */
export default function PendingTasks({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return null
  return (
    <div className="overflow-hidden rounded-2xl border border-amber-300 bg-amber-50">
      <div className="flex items-center gap-2 px-4 pt-3 text-sm font-bold text-amber-900">
        Bekleyen işlerin
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] text-white">{tasks.length}</span>
      </div>
      <div className="mt-1 divide-y divide-amber-200/70">
        {tasks.map((t) => (
          <Link key={`${t.kind}-${t.to}`} to={t.to} className="flex items-center gap-3 px-4 py-2.5 hover:bg-amber-100/60">
            <Icon name={ICON[t.kind]} size={18} className="shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-amber-900">{t.title}</div>
              <div className="truncate text-xs text-amber-800/75">{t.detail}</div>
            </div>
            <span className="text-amber-700">→</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
