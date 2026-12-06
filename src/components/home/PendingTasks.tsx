import { Link } from 'react-router-dom'
import type { Task } from '../../lib/home'
import { Icon } from '../ui'

/** Kullanıcının yapması gereken işler (tasarım 4C): yeşil şerit + liste; her satır ilgili sayfaya gider */
export default function PendingTasks({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return null
  return (
    <div>
      <Link to={tasks[0]!.to} className="flex items-center justify-between bg-brand px-5 py-4 text-black hover:brightness-110">
        <span className="font-display text-[26px]">
          {tasks.length} İŞ SENİ
          <br />
          BEKLİYOR
        </span>
        <Icon name="arrow" size={22} />
      </Link>
      <div className="border border-t-0 border-white/12">
        {tasks.map((t, i) => (
          <Link
            key={`${t.kind}-${t.to}`}
            to={t.to}
            className={`flex items-center justify-between gap-3 px-5 py-3 text-[13px] hover:bg-white/3 ${i ? 'border-t border-white/8' : ''}`}
          >
            <span className="shrink-0 font-bold">{t.title}</span>
            <span className="truncate text-muted">{t.detail}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
