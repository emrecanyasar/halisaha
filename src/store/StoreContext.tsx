import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { JoinRequest } from '../types'
import type { Account, AppData, Attendance, Attributes, BaseVote, Foot, Goal, GoalClaim, Group, Match, OpponentAd, PitchPos, Player, Position, TeamSide, Vote } from '../types'
import { FORMATIONS } from '../lib/constants'
import { CLUB_NAME, createSeedData, emptyData, withMainGroup, withPresetAccounts, withPresetMatch, withRoster, withoutSamples } from '../lib/seed'
import { withDemoGroups } from '../lib/demo'
import { isAdmin, newInviteCode, normalizeCode } from '../lib/groups'
import { uid } from '../lib/utils'
import { hashPassword, normalizeEmail } from '../lib/auth'
import { dropOnPitch, moveOnPitch } from '../lib/pitch'
import { buildGoals, goalsForScore, type Tally } from '../lib/goals'
import { REMOTE, supabase } from '../lib/supabase'
import { fetchAll, remote } from '../lib/remote'
import { blobToDataUrl, resizeImage } from '../lib/image'
import { setLocalMvpVotes, setPlayerPositions, setServerAggregates } from '../lib/server'

/**
 * Veri katmanı.
 * - Supabase bağlıysa (REMOTE): veriler veritabanından okunur; her işlem önce ekranda hemen
 *   uygulanır, sonra veritabanına yazılır ve ardından sunucudaki son hâl yeniden çekilir.
 * - Bağlı değilse: her şey tarayıcının localStorage'ında tutulur (örnek gruplarla birlikte).
 */
const STORAGE_KEY = 'halisaha:v1'

/** Eski kayıtları güncel sürüme taşır. */
export const migrate = (raw: unknown): AppData | null => {
  const d = raw as Omit<Partial<AppData>, 'version'> & { version?: number; club?: { name: string } }
  if (!d || !Array.isArray(d.players)) return null
  // Ara sürümler eski şekilde (club alanlı) olduğu için gevşek tipte ilerler
  type Loose = Omit<AppData, 'version'> & { version: number; club?: { name: string } }
  let out = d as unknown as Loose
  if (out.version === 1) out = { ...out, version: 2, accounts: [], currentUserId: null }
  if (out.version === 2) out = withRoster({ ...out, version: 3, club: { name: CLUB_NAME } } as unknown as AppData) as unknown as Loose
  if (out.version === 3) out = withoutSamples({ ...out, version: 4 } as unknown as AppData) as unknown as Loose
  if (out.version === 4) out = withPresetAccounts({ ...out, version: 5 } as unknown as AppData) as unknown as Loose
  if (out.version === 5) out = withPresetMatch({ ...out, version: 6, groups: [] } as unknown as AppData) as unknown as Loose
  if (out.version === 6) {
    // Tek kulüpten çoklu gruba geçiş
    const name = out.club?.name ?? CLUB_NAME
    const { club: _club, ...rest } = out
    out = withMainGroup({ ...rest, version: 7, groups: (rest.groups ?? []).filter((g) => !g.demo) } as unknown as AppData, name) as unknown as Loose
  }
  if (out.version === 7) out = { ...out, version: 8, opponentAds: (out.opponentAds ?? []).filter((a) => !a.id.startsWith('demo-')) }
  if (out.version === 8) {
    // Yeni rating sistemi: genel puan kalktı, mevkiler Savunma/Atak oldu, ilk değerlendirme eklendi
    const POS: Record<string, Position> = { DEF: 'SAV', FV: 'ATK' }
    const votes = (out.votes ?? []).map(({ rating: _r, ...v }: Vote & { rating?: number }) => v)
    const rated = new Set(votes.map((v) => v.targetId))
    out = {
      ...out,
      version: 9,
      votes,
      baseVotes: [],
      players: out.players.map((p) => ({ ...p, position: POS[p.position as string] ?? p.position, ...(rated.has(p.id) ? { legacyRating: true } : {}) })),
    }
  }
  if (out.version === 9) {
    // Hız özelliği eklendi: eski oylarda hız yerine fizik puanı kullanılır
    const withHiz = <T extends { attrs: Attributes | null }>(v: T): T => (v.attrs && v.attrs.hiz == null ? { ...v, attrs: { ...v.attrs, hiz: v.attrs.fizik } } : v)
    out = { ...out, version: 10, votes: (out.votes ?? []).map(withHiz), baseVotes: (out.baseVotes ?? []).map(withHiz) }
  }
  if (out.version === 10) out = { ...out, version: 11, goalClaims: [] }
  if (out.version === 11) out = { ...out, version: 12, mvpVotes: [], joinRequests: [] }
  return out.version === 12 ? (out as unknown as AppData) : null
}

/** Tarayıcı modunda oyuncu birleştirme: src'nin tüm kayıtları dst'ye geçer, src silinir (hesap dst'ye bağlanır) */
const mergePlayers = (d: AppData, src: string, dst: string): AppData => {
  const guest = d.players.find((p) => p.id === dst)
  const mine = d.players.find((p) => p.id === src)
  if (!guest || !mine) return d
  // Kimlik ve geçmiş hesapsız kayıttan, profil bilgileri kullanıcının kendi profilinden
  const keep = { ...guest, name: mine.name, number: mine.number, foot: mine.foot, size: mine.size, position: mine.position, position2: mine.position2, legacyRating: guest.legacyRating || mine.legacyRating }
  const { server, ...rest } = d
  const swapped = JSON.parse(JSON.stringify({ ...rest, players: rest.players.filter((p) => p.id !== src && p.id !== dst) }).split(src).join(dst)) as AppData
  const uniq = <T,>(xs: T[], key: (x: T) => string) => [...new Map(xs.map((x) => [key(x), x])).values()]
  return {
    ...swapped,
    server,
    players: [...swapped.players, keep],
    groups: swapped.groups.map((g) => ({ ...g, memberIds: [...new Set(g.memberIds)], adminIds: [...new Set(g.adminIds)] })),
    votes: uniq(swapped.votes.filter((v) => v.voterId !== v.targetId), (v) => `${v.matchId}|${v.voterId}|${v.targetId}`),
    baseVotes: uniq(swapped.baseVotes.filter((v) => v.voterId !== v.targetId), (v) => `${v.voterId}|${v.targetId}`),
    mvpVotes: uniq(swapped.mvpVotes.filter((v) => v.voterId !== v.playerId), (v) => `${v.matchId}|${v.voterId}`),
    goalClaims: uniq(swapped.goalClaims, (c) => `${c.matchId}|${c.playerId}`),
    joinRequests: swapped.joinRequests.filter((r) => r.playerId !== dst || r.claimPlayerId !== dst),
  }
}

const load = (): AppData => {
  if (REMOTE) return emptyData()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = migrate(JSON.parse(raw))
      if (parsed) return withDemoGroups(parsed)
    }
  } catch {
    /* depolama kullanılamıyor olabilir */
  }
  return createSeedData()
}

const save = (data: AppData) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    /* yoksay */
  }
}

export type NewMatchInput = Pick<Match, 'groupId' | 'date' | 'time' | 'venue' | 'playersPerSide'> & {
  teamAName: string
  teamAColor: string
  teamBName: string
  teamBColor: string
}

const resizeSlots = (slots: (string | null)[], n: number) => {
  const s = slots.slice(0, n)
  while (s.length < n) s.push(null)
  return s
}

export type AuthResult = { ok: true } | { ok: false; error: string }

export interface RegisterInput {
  name: string
  email: string
  password: string
  /** Ekipte zaten var olan, hesabı olmayan bir oyuncu profilini sahiplenmek için */
  claimPlayerId: string | null
  position: Position
  position2?: Position
  number: number
  foot: Foot
}

/** Veritabanı modunda işlemlerin yazılması ve yenileme */
interface Remote {
  write: (fn: () => Promise<unknown>) => void
  refresh: () => Promise<void>
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

const createActions = (set: (fn: (d: AppData) => AppData) => void, get: () => AppData, rt: Remote | null) => ({
  // ---- Oturum (deneme sürümü: her şey bu cihazda) ----
  login: async (email: string, password: string): Promise<AuthResult> => {
    const e = normalizeEmail(email)
    if (rt) {
      try {
        await remote.signIn(e, password)
        await rt.refresh()
        return get().currentUserId ? { ok: true } : { ok: false, error: 'Hesabına bağlı oyuncu profili bulunamadı.' }
      } catch (err) {
        return { ok: false, error: errorText(err) }
      }
    }
    const acc = get().accounts.find((a) => a.email === e)
    if (!acc || acc.passwordHash !== (await hashPassword(e, password))) return { ok: false, error: 'E-posta ya da şifre hatalı.' }
    set((d) => ({ ...d, currentUserId: acc.playerId }))
    return { ok: true }
  },
  register: async (input: RegisterInput): Promise<AuthResult> => {
    const e = normalizeEmail(input.email)
    const d0 = get()
    if (rt) {
      try {
        const userId = await remote.signUp(e, input.password)
        if (input.claimPlayerId) {
          await remote.claimPlayer(input.claimPlayerId)
          if (input.name.trim()) await remote.updatePlayer(input.claimPlayerId, { name: input.name.trim() })
        } else {
          await remote.createOwnPlayer(userId, { id: uid(), name: input.name.trim(), position: input.position, position2: input.position2, number: input.number, foot: input.foot })
        }
        await rt.refresh()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: errorText(err) }
      }
    }
    if (d0.accounts.some((a) => a.email === e)) return { ok: false, error: 'Bu e-posta ile zaten bir hesap var.' }
    if (input.claimPlayerId && d0.accounts.some((a) => a.playerId === input.claimPlayerId))
      return { ok: false, error: 'Bu oyuncu profili başka bir hesaba bağlı.' }
    const passwordHash = await hashPassword(e, input.password)
    const now = new Date().toISOString()
    const playerId = input.claimPlayerId ?? uid()
    const account: Account = { id: uid(), email: e, passwordHash, playerId, createdAt: now }
    set((d) => ({
      ...d,
      accounts: [...d.accounts, account],
      players: input.claimPlayerId
        ? d.players.map((p) => (p.id === playerId ? { ...p, name: input.name.trim() || p.name } : p))
        : [...d.players, { id: playerId, name: input.name.trim(), position: input.position, position2: input.position2, number: input.number, foot: input.foot, createdAt: now }],
      currentUserId: playerId,
    }))
    return { ok: true }
  },
  logout: () => {
    set((d) => ({ ...d, currentUserId: null }))
    if (rt) void remote.signOut().then(() => rt.refresh())
  },
  updateEmail: async (playerId: string, email: string): Promise<AuthResult> => {
    const e = normalizeEmail(email)
    const d0 = get()
    if (rt) {
      if (d0.accounts.find((a) => a.playerId === playerId)?.email === e) return { ok: true }
      try {
        await remote.updateEmail(e)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: errorText(err) }
      }
    }
    if (d0.accounts.some((a) => a.email === e && a.playerId !== playerId)) return { ok: false, error: 'Bu e-posta başka bir hesapta kullanılıyor.' }
    set((d) => ({ ...d, accounts: d.accounts.map((a) => (a.playerId === playerId ? { ...a, email: e } : a)) }))
    return { ok: true }
  },
  changePassword: async (playerId: string, current: string, next: string): Promise<AuthResult> => {
    const acc = get().accounts.find((a) => a.playerId === playerId)
    if (!acc) return { ok: false, error: 'Hesap bulunamadı.' }
    if (rt) {
      try {
        await remote.changePassword(acc.email, current, next)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: errorText(err) }
      }
    }
    if (acc.passwordHash !== (await hashPassword(acc.email, current))) return { ok: false, error: 'Mevcut şifre hatalı.' }
    const passwordHash = await hashPassword(acc.email, next)
    set((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === acc.id ? { ...a, passwordHash } : a)) }))
    return { ok: true }
  },

  setCurrentUser: (id: string | null) => set((d) => ({ ...d, currentUserId: id })),

  /** Yeni oyuncu profili. groupId verilirse o gruba üye olarak eklenir (hesabı olmayan oyuncular için). */
  addPlayer: (p: Omit<Player, 'id' | 'createdAt'>, groupId?: string) => {
    const player: Player = { ...p, id: uid(), createdAt: new Date().toISOString() }
    set((d) => ({
      ...d,
      players: [...d.players, player],
      groups: groupId ? d.groups.map((g) => (g.id === groupId ? { ...g, memberIds: [...g.memberIds, player.id] } : g)) : d.groups,
    }))
    if (rt && groupId) rt.write(() => remote.addGuestPlayer(groupId, player))
    return player
  },
  /** Oyuncu fotoğrafı yükler (null = kaldır). Hata olursa mesajını döner. */
  setPlayerPhoto: async (id: string, file: File | null): Promise<string | null> => {
    const old = get().players.find((p) => p.id === id)?.photoUrl
    try {
      let url: string | undefined
      if (file) {
        const blob = await resizeImage(file, { max: 512, square: true })
        url = rt ? await remote.uploadPhoto(`oyuncu/${id}/${Date.now()}.jpg`, blob) : await blobToDataUrl(blob)
      }
      set((d) => ({ ...d, players: d.players.map((p) => (p.id === id ? { ...p, photoUrl: url } : p)) }))
      if (rt) {
        await remote.updatePlayer(id, { photoUrl: url })
        void remote.removePhoto(old).catch(() => {})
      }
      return null
    } catch (err) {
      return errorText(err)
    }
  },
  /** Grup kapak fotoğrafı yükler (null = kaldır). Hata olursa mesajını döner. */
  setGroupCover: async (id: string, file: File | null): Promise<string | null> => {
    const old = get().groups.find((g) => g.id === id)?.coverUrl
    try {
      let url: string | undefined
      if (file) {
        const blob = await resizeImage(file, { max: 1400, quality: 0.8 })
        url = rt ? await remote.uploadPhoto(`grup/${id}/${Date.now()}.jpg`, blob) : await blobToDataUrl(blob)
      }
      set((d) => ({ ...d, groups: d.groups.map((g) => (g.id === id ? { ...g, coverUrl: url } : g)) }))
      if (rt) {
        await remote.updateGroup(id, { coverUrl: url })
        void remote.removePhoto(old).catch(() => {})
      }
      return null
    } catch (err) {
      return errorText(err)
    }
  },
  updatePlayer: (id: string, patch: Partial<Player>) => {
    set((d) => ({ ...d, players: d.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
    if (rt) rt.write(() => remote.updatePlayer(id, patch))
  },
  deletePlayer: (id: string) => {
    if (rt) rt.write(() => remote.deletePlayer(id))
    set((d) => ({
      ...d,
      players: d.players.filter((p) => p.id !== id),
      matches: d.matches.map((m) => ({
        ...m,
        teamA: { ...m.teamA, slots: m.teamA.slots.map((s) => (s === id ? null : s)) },
        teamB: { ...m.teamB, slots: m.teamB.slots.map((s) => (s === id ? null : s)) },
      })),
      votes: d.votes.filter((v) => v.voterId !== id && v.targetId !== id),
      mvpVotes: d.mvpVotes.filter((v) => v.voterId !== id && v.playerId !== id),
      baseVotes: d.baseVotes.filter((v) => v.voterId !== id && v.targetId !== id),
      accounts: d.accounts.filter((a) => a.playerId !== id),
      groups: d.groups.map((g) => ({ ...g, memberIds: g.memberIds.filter((x) => x !== id), adminIds: g.adminIds.filter((x) => x !== id) })),
      currentUserId: d.currentUserId === id ? null : d.currentUserId,
    }))
  },

  createMatch: (input: NewMatchInput) => {
    const formation = FORMATIONS[input.playersPerSide]![0]!
    const empty = Array<string | null>(input.playersPerSide).fill(null)
    const match: Match = {
      id: uid(),
      groupId: input.groupId,
      date: input.date,
      time: input.time,
      venue: input.venue,
      playersPerSide: input.playersPerSide,
      status: 'planned',
      teamA: { name: input.teamAName, color: input.teamAColor, formation, slots: [...empty] },
      teamB: { name: input.teamBName, color: input.teamBColor, formation, slots: [...empty] },
      goals: [],
      votingClosed: false,
      createdAt: new Date().toISOString(),
    }
    set((d) => ({ ...d, matches: [...d.matches, match] }))
    return match
  },
  updateMatch: (id: string, patch: Partial<Match>) =>
    set((d) => ({ ...d, matches: d.matches.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
  deleteMatch: (id: string) =>
    set((d) => ({ ...d, matches: d.matches.filter((m) => m.id !== id), votes: d.votes.filter((v) => v.matchId !== id), mvpVotes: d.mvpVotes.filter((v) => v.matchId !== id) })),

  setPlayersPerSide: (id: string, n: number) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== id) return m
        const formation = FORMATIONS[n]![0]!
        return {
          ...m,
          playersPerSide: n,
          teamA: { ...m.teamA, formation, slots: resizeSlots(m.teamA.slots, n), positions: [] },
          teamB: { ...m.teamB, formation, slots: resizeSlots(m.teamB.slots, n), positions: [] },
        }
      }),
    })),
  setFormation: (id: string, side: TeamSide, formation: number[]) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== id) return m
        const key = side === 'A' ? 'teamA' : 'teamB'
        return { ...m, [key]: { ...m[key], formation, positions: [] } }
      }),
    })),
  /** Sahada sürüklenen oyuncunun yeni konumu (null = dizilişteki yerine dön) */
  setSlotPosition: (id: string, side: TeamSide, index: number, pos: PitchPos | null) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== id) return m
        const key = side === 'A' ? 'teamA' : 'teamB'
        const positions = [...(m[key].positions ?? [])]
        while (positions.length < m[key].slots.length) positions.push(null)
        positions[index] = pos
        return { ...m, [key]: { ...m[key], positions } }
      }),
    })),
  /** Sahadaki oyuncuyu taşı; orta sahayı geçerse diğer takıma geçer */
  moveOnPitch: (id: string, side: TeamSide, index: number, pos: PitchPos) =>
    set((d) => ({ ...d, matches: d.matches.map((m) => (m.id === id ? moveOnPitch(m, side, index, pos) : m)) })),
  /** Kadrodan sahaya sürüklenip bırakılan oyuncu */
  dropOnPitch: (id: string, playerId: string, pos: PitchPos) =>
    set((d) => ({ ...d, matches: d.matches.map((m) => (m.id === id ? dropOnPitch(m, playerId, pos) : m)) })),
  resetPositions: (id: string) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) =>
        m.id === id ? { ...m, teamA: { ...m.teamA, positions: [] }, teamB: { ...m.teamB, positions: [] } } : m,
      ),
    })),

  /** Bir slota oyuncu koyar. Oyuncu başka bir slottaysa yer değiştirirler. */
  assignSlot: (id: string, side: TeamSide, index: number, playerId: string | null) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== id) return m
        const a = [...m.teamA.slots]
        const b = [...m.teamB.slots]
        const target = side === 'A' ? a : b
        const previous = target[index] ?? null
        if (playerId) {
          for (const arr of [a, b]) {
            const i = arr.indexOf(playerId)
            if (i !== -1) arr[i] = previous
          }
        }
        target[index] = playerId
        return { ...m, teamA: { ...m.teamA, slots: a }, teamB: { ...m.teamB, slots: b } }
      }),
    })),
  setLineups: (id: string, a: (string | null)[], b: (string | null)[]) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) =>
        m.id === id ? { ...m, teamA: { ...m.teamA, slots: a }, teamB: { ...m.teamB, slots: b } } : m,
      ),
    })),

  setGoals: (id: string, goals: Goal[]) =>
    set((d) => ({ ...d, matches: d.matches.map((m) => (m.id === id ? { ...m, goals } : m)) })),
  /** Maçı bitirir: yönetici sadece skoru girer, gol / asistler oyuncu bildirimiyle gelir */
  finishMatch: (id: string, scoreA: number, scoreB: number, votingHours: number | null) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) =>
        m.id === id
          ? {
              ...m,
              goals: goalsForScore([], scoreA, scoreB),
              status: 'finished',
              votingClosed: false,
              goalsPending: true,
              votingDeadline: votingHours ? new Date(Date.now() + votingHours * 3600_000).toISOString() : undefined,
            }
          : m,
      ),
    })),
  /**
   * Oylamaya ek süre verir: süre dolmuşsa ya da oylama kapatılmışsa yeniden açılır.
   * Süre, dolmamışsa kalan süreye, dolmuşsa şu andan itibaren eklenir.
   */
  extendVoting: (id: string, hours: number) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== id) return m
        const base = Math.max(Date.now(), m.votingDeadline && !m.votingClosed ? Date.parse(m.votingDeadline) : 0)
        return { ...m, votingClosed: false, votingDeadline: new Date(base + hours * 3600_000).toISOString() }
      }),
    })),
  /** Bitmiş maçın skorunu düzeltir. Skor değişirse gol / asistler yeniden onaya düşer. */
  setScore: (id: string, scoreA: number, scoreB: number) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== id) return m
        const changed = m.goals.filter((g) => g.team === 'A').length !== scoreA || m.goals.filter((g) => g.team === 'B').length !== scoreB
        return changed ? { ...m, goals: goalsForScore(m.goals, scoreA, scoreB), goalsPending: true } : m
      }),
    })),
  /** Oyuncunun kendi gol / asist bildirimi (onay beklerken değiştirilebilir) */
  setGoalClaim: (matchId: string, goals: number, assists: number) => {
    const me = get().currentUserId
    if (!me) return
    const claim: GoalClaim = { matchId, playerId: me, goals, assists, updatedAt: new Date().toISOString() }
    set((d) => ({ ...d, goalClaims: [...d.goalClaims.filter((c) => !(c.matchId === matchId && c.playerId === me)), claim] }))
    if (rt) rt.write(() => remote.saveGoalClaim(claim))
  },
  /** Yönetici gol / asistleri onaylar: sayılar oyunculara dağıtılır ve görünür olur */
  approveGoals: (matchId: string, values: Record<string, Tally>) =>
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => (m.id === matchId ? { ...m, goals: buildGoals(m, values), goalsPending: false } : m)),
    })),
  reopenMatch: (id: string) => {
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => (m.id === id ? { ...m, status: 'planned', votingClosed: false } : m)),
      votes: d.votes.filter((v) => v.matchId !== id),
      mvpVotes: d.mvpVotes.filter((v) => v.matchId !== id),
    }))
    if (rt) rt.write(() => remote.reopenMatch(id))
  },
  setVotingClosed: (id: string, closed: boolean) =>
    set((d) => ({ ...d, matches: d.matches.map((m) => (m.id === id ? { ...m, votingClosed: closed } : m)) })),

  /** Bir oy verenin bu maçtaki tüm oylarını ve maçın oyuncusu seçimini kaydeder (öncekilerin yerine geçer). */
  submitVotes: (matchId: string, voterId: string, entries: { targetId: string; attrs: Attributes }[], mvpId: string | null) => {
    if (rt)
      rt.write(async () => {
        // Önce MVP: özellik oyları tamamlanınca oylama kapanabilir, sonra MVP oyu reddedilir
        if (mvpId) await remote.submitMvpVote(matchId, voterId, mvpId)
        await remote.submitVotes(matchId, voterId, entries)
      })
    set((d) => {
      const now = new Date().toISOString()
      const kept = d.votes.filter((v) => !(v.matchId === matchId && v.voterId === voterId))
      const fresh: Vote[] = entries.map((e) => ({ id: uid(), matchId, voterId, createdAt: now, ...e }))
      const mvpKept = d.mvpVotes.filter((v) => !(v.matchId === matchId && v.voterId === voterId))
      return { ...d, votes: [...kept, ...fresh], mvpVotes: mvpId ? [...mvpKept, { matchId, voterId, playerId: mvpId }] : mvpKept }
    })
  },

  /** İlk değerlendirme (ana rating). attrs null = "Tanımıyorum, geç". Öncekinin yerine geçer. */
  submitBaseVote: (targetId: string, attrs: Attributes | null) => {
    const me0 = get().currentUserId
    if (rt && me0 && me0 !== targetId) rt.write(() => remote.submitBaseVote(me0, targetId, attrs))
    set((d) => {
      const me = d.currentUserId
      if (!me || me === targetId) return d
      const vote: BaseVote = { id: uid(), voterId: me, targetId, attrs, createdAt: new Date().toISOString() }
      return { ...d, baseVotes: [...d.baseVotes.filter((v) => !(v.voterId === me && v.targetId === targetId)), vote] }
    })
  },

  // ---- Gruplar ----
  /** Yeni grup kurar; kuran kişi yönetici ve üye olur. */
  createGroup: (name: string, isPublic: boolean): Group | null => {
    const me = get().currentUserId
    if (!me) return null
    const group: Group = {
      id: uid(),
      name: name.trim(),
      inviteCode: newInviteCode(),
      adminIds: [me],
      memberIds: [me],
      isPublic,
      createdAt: new Date().toISOString(),
    }
    set((d) => ({ ...d, groups: [...d.groups, group] }))
    if (rt) rt.write(() => remote.createGroup(group))
    return group
  },
  /** Davet linki önizlemesi (gruba katılmadan önce) */
  previewInvite: async (code: string): Promise<{ id: string; name: string; members: number; admins: string[]; guests: { id: string; name: string }[] } | null> => {
    if (rt) {
      try {
        const p = await remote.invitePreview(code)
        if (!p) return null
        const guests = await remote.inviteGuests(code).catch(() => [])
        return { ...p, guests }
      } catch {
        return null
      }
    }
    const d0 = get()
    const g = d0.groups.find((x) => !x.demo && x.inviteCode === normalizeCode(code))
    if (!g) return null
    const guests = d0.players.filter((p) => g.memberIds.includes(p.id) && !d0.accounts.some((a) => a.playerId === p.id)).map((p) => ({ id: p.id, name: p.name }))
    return { id: g.id, name: g.name, members: g.memberIds.length, admins: d0.players.filter((p) => g.adminIds.includes(p.id)).map((p) => p.name), guests }
  },
  /** Davet koduyla katılma isteği gönderir (zaten üyeyse doğrudan grubu döndürür). claim: "gruptaki bu hesapsız kayıt benim" önerisi */
  joinGroupByCode: async (code: string, claim: string | null = null): Promise<{ ok: true; groupId: string; pending: boolean } | { ok: false; error: string }> => {
    const d0 = get()
    const me = d0.currentUserId
    if (!me) return { ok: false, error: 'Önce giriş yap.' }
    if (rt) {
      try {
        const groupId = await remote.joinGroup(code, claim)
        await rt.refresh()
        const member = get().groups.find((g) => g.id === groupId)?.memberIds.includes(me) ?? false
        return { ok: true, groupId, pending: !member }
      } catch (err) {
        return { ok: false, error: errorText(err) }
      }
    }
    const c = normalizeCode(code)
    const g = d0.groups.find((x) => !x.demo && x.inviteCode === c)
    if (!g) return { ok: false, error: 'Bu kodla bir grup bulunamadı.' }
    if (g.memberIds.includes(me)) return { ok: true, groupId: g.id, pending: false }
    const req: JoinRequest = { groupId: g.id, playerId: me, claimPlayerId: claim ?? undefined, createdAt: new Date().toISOString() }
    set((d) => ({ ...d, joinRequests: [...d.joinRequests.filter((r) => !(r.groupId === g.id && r.playerId === me)), req] }))
    return { ok: true, groupId: g.id, pending: true }
  },
  /** Yönetici isteği onaylar; mergeInto verilirse kişi gruptaki o hesapsız oyuncuyla birleşir (maçları ve ratingi ona geçer) */
  approveJoinRequest: async (groupId: string, playerId: string, mergeInto: string | null): Promise<string | null> => {
    if (rt) {
      try {
        await remote.approveJoinRequest(groupId, playerId, mergeInto)
        await rt.refresh()
        return null
      } catch (err) {
        return errorText(err)
      }
    }
    set((d) => {
      const rest = { ...d, joinRequests: d.joinRequests.filter((r) => !(r.groupId === groupId && r.playerId === playerId)) }
      if (!mergeInto) return { ...rest, groups: rest.groups.map((g) => (g.id === groupId && !g.memberIds.includes(playerId) ? { ...g, memberIds: [...g.memberIds, playerId] } : g)) }
      return mergePlayers(rest, playerId, mergeInto)
    })
    return null
  },
  rejectJoinRequest: (groupId: string, playerId: string) => {
    if (rt) rt.write(() => remote.rejectJoinRequest(groupId, playerId))
    set((d) => ({ ...d, joinRequests: d.joinRequests.filter((r) => !(r.groupId === groupId && r.playerId === playerId)) }))
  },
  /** Üyeyi gruptan çıkarır (kendisi ayrılabilir ya da yönetici çıkarabilir). Yönetici kalmazsa ilk üye yönetici olur. */
  removeMember: (groupId: string, playerId: string) => {
    if (rt) rt.write(() => remote.removeMember(groupId, playerId))
    set((d) => ({
      ...d,
      groups: d.groups.map((g) => {
        if (g.id !== groupId) return g
        const memberIds = g.memberIds.filter((x) => x !== playerId)
        let adminIds = g.adminIds.filter((x) => x !== playerId)
        if (!adminIds.length && memberIds.length) adminIds = [memberIds[0]!]
        return { ...g, memberIds, adminIds }
      }),
    }))
  },
  setAdmin: (groupId: string, playerId: string, on: boolean) => {
    if (rt) rt.write(() => remote.setAdmin(groupId, playerId, on))
    set((d) => ({
      ...d,
      groups: d.groups.map((g) => {
        if (g.id !== groupId) return g
        const adminIds = on ? [...new Set([...g.adminIds, playerId])] : g.adminIds.filter((x) => x !== playerId)
        return adminIds.length ? { ...g, adminIds } : g // son yönetici kendini düşüremez
      }),
    }))
  },
  updateGroup: (id: string, patch: Partial<Pick<Group, 'name' | 'isPublic' | 'coverUrl'>>) => {
    set((d) => ({ ...d, groups: d.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }))
    if (rt) rt.write(() => remote.updateGroup(id, patch))
  },
  regenerateInviteCode: (id: string) => {
    set((d) => ({ ...d, groups: d.groups.map((g) => (g.id === id ? { ...g, inviteCode: newInviteCode() } : g)) }))
    if (rt) rt.write(() => remote.regenerateInviteCode(id))
  },
  /** Grubu siler (sadece yönetici). Maçları ve oyları da silinir. */
  deleteGroup: (id: string) => {
    if (rt && isAdmin(get().groups.find((x) => x.id === id), get().currentUserId)) rt.write(() => remote.deleteGroup(id))
    set((d) => {
      const g = d.groups.find((x) => x.id === id)
      if (!g || !isAdmin(g, d.currentUserId)) return d
      const gone = new Set(d.matches.filter((m) => m.groupId === id).map((m) => m.id))
      return {
        ...d,
        groups: d.groups.filter((x) => x.id !== id),
        matches: d.matches.filter((m) => !gone.has(m.id)),
        votes: d.votes.filter((v) => !gone.has(v.matchId)),
        mvpVotes: d.mvpVotes.filter((v) => !gone.has(v.matchId)),
      }
    })
  },

  /** Yaklaşan maça katılım (null = cevabı geri al) */
  setAttendance: (matchId: string, playerId: string, value: Attendance | null) => {
    if (rt) rt.write(() => remote.setAttendance(matchId, playerId, value))
    set((d) => ({
      ...d,
      matches: d.matches.map((m) => {
        if (m.id !== matchId) return m
        const attendance = { ...(m.attendance ?? {}) }
        if (value) attendance[playerId] = value
        else delete attendance[playerId]
        return { ...m, attendance }
      }),
    }))
  },

  // ---- Rakip ilanları ----
  createAd: (input: Omit<OpponentAd, 'id' | 'ownerId' | 'status' | 'createdAt'>): OpponentAd | null => {
    const me = get().currentUserId
    if (!me) return null
    const ad: OpponentAd = { ...input, id: uid(), ownerId: me, status: 'open', createdAt: new Date().toISOString() }
    set((d) => ({ ...d, opponentAds: [...d.opponentAds, ad] }))
    if (rt) rt.write(() => remote.createAd(ad))
    return ad
  },
  /** Sadece ilan sahibi kapatabilir / açabilir */
  setAdStatus: (id: string, status: OpponentAd['status']) => {
    set((d) => ({ ...d, opponentAds: d.opponentAds.map((a) => (a.id === id && a.ownerId === d.currentUserId ? { ...a, status } : a)) }))
    if (rt) rt.write(() => remote.setAdStatus(id, status))
  },
  deleteAd: (id: string) => {
    set((d) => ({ ...d, opponentAds: d.opponentAds.filter((a) => !(a.id === id && a.ownerId === d.currentUserId)) }))
    if (rt) rt.write(() => remote.deleteAd(id))
  },

  replaceAll: (data: AppData) => set(() => withDemoGroups(data)),
  loadSeed: () => set(() => createSeedData()),
  clearAll: () => set(() => withDemoGroups(emptyData())),
})

type Actions = ReturnType<typeof createActions>
interface Store extends Actions {
  data: AppData
  /** Veritabanı modu mu? */
  remoteMode: boolean
  /** İlk yükleme sürüyor mu? (oturum ve veriler veritabanından geliyor) */
  loading: boolean
  /** Son yazma hatası (gösterilip kapatılabilir) */
  syncError: string | null
  clearSyncError: () => void
}

const Ctx = createContext<Store | null>(null)

/** Maçın katılım dışındaki alanları değişti mi? (katılım ayrı tabloda tutulur) */
const matchKey = (m: Match) => JSON.stringify({ ...m, attendance: undefined })

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(load)
  const [loading, setLoading] = useState(REMOTE)
  const [syncError, setSyncError] = useState<string | null>(null)
  const ref = useRef(data)
  ref.current = data
  // İstatistik fonksiyonları sunucudan gelen ortalamaları buradan okur
  setServerAggregates(data.server ?? null)
  const positions = useMemo(() => new Map(data.players.map((p) => [p.id, p.position])), [data.players])
  setPlayerPositions(positions)
  setLocalMvpVotes(data.server ? null : data.mvpVotes)

  // ---- Veritabanı senkronizasyonu ----
  const pending = useRef(0)
  const skipDiff = useRef(false)
  const prevMatches = useRef(data.matches)
  const saveTimers = useRef(new Map<string, number>())
  const refreshTimer = useRef<number | undefined>(undefined)

  const rt = useMemo<Remote | null>(() => {
    if (!REMOTE) return null
    const self: Remote = {
      refresh: async () => {
        if (pending.current > 0) return // yazmalar bitince zaten yenilenecek
        try {
          const fresh = await fetchAll()
          if (pending.current > 0) return
          skipDiff.current = true
          setData(fresh)
        } catch (e) {
          setSyncError(errorText(e))
        }
      },
      write: (fn) => {
        pending.current++
        fn()
          .catch((e) => setSyncError(errorText(e)))
          .finally(() => {
            pending.current--
            if (pending.current === 0) {
              window.clearTimeout(refreshTimer.current)
              refreshTimer.current = window.setTimeout(() => void self.refresh(), 250)
            }
          })
      },
    }
    return self
  }, [])

  // İlk yükleme, oturum değişiklikleri ve sekmeye dönüş
  useEffect(() => {
    if (!rt || !supabase) return
    void rt.refresh().finally(() => setLoading(false))
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') window.setTimeout(() => void rt.refresh(), 0)
    })
    const onFocus = () => void rt.refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      sub.subscription.unsubscribe()
      window.removeEventListener('focus', onFocus)
    }
  }, [rt])

  // Oylama süresi dolan maç varsa o anda yenile (ratingler sunucuda açılır)
  useEffect(() => {
    if (!rt) return
    const now = Date.now()
    const next = Math.min(
      ...data.matches.map((m) => (m.status === 'finished' && !m.votingClosed && m.votingDeadline ? Date.parse(m.votingDeadline) : Infinity)).filter((t) => t > now),
    )
    if (!Number.isFinite(next) || next - now > 86_400_000) return
    const t = window.setTimeout(() => void rt.refresh(), next - now + 1500)
    return () => window.clearTimeout(t)
  }, [data.matches, rt])

  useEffect(() => {
    if (!rt) {
      save(data)
      return
    }
    // Maç değişikliklerini bul ve yaz (kadro, diziliş, skor... hepsi maç satırında)
    const prev = prevMatches.current
    prevMatches.current = data.matches
    if (skipDiff.current) {
      skipDiff.current = false
      return
    }
    if (prev === data.matches) return
    const before = new Map(prev.map((m) => [m.id, m]))
    for (const m of data.matches) {
      const p = before.get(m.id)
      if (p === m || (p && matchKey(p) === matchKey(m))) continue
      // Sürükleme gibi art arda değişiklikler tek yazmada birleşsin
      window.clearTimeout(saveTimers.current.get(m.id))
      pending.current++
      saveTimers.current.set(
        m.id,
        window.setTimeout(() => {
          pending.current--
          const cur = ref.current.matches.find((x) => x.id === m.id)
          if (cur) rt.write(() => remote.saveMatch(cur))
        }, 400),
      )
    }
    const now = new Set(data.matches.map((m) => m.id))
    for (const p of prev) if (!now.has(p.id)) rt.write(() => remote.deleteMatch(p.id))
  }, [data, rt])

  const set = useCallback((fn: (d: AppData) => AppData) => setData(fn), [])
  const actions = useMemo(() => createActions(set, () => ref.current, rt), [set, rt])
  const clearSyncError = useCallback(() => setSyncError(null), [])
  const value = useMemo(
    () => ({ data, ...actions, remoteMode: REMOTE, loading, syncError, clearSyncError }),
    [data, actions, loading, syncError, clearSyncError],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useStore = () => {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore StoreProvider içinde kullanılmalı')
  return s
}

export const usePlayerMap = () => {
  const { data } = useStore()
  return useMemo(() => new Map(data.players.map((p) => [p.id, p])), [data.players])
}

/** Bir grupta oturum açmış kullanıcının yetkileri */
export const useGroupAccess = (groupId: string | undefined) => {
  const { data } = useStore()
  const group = data.groups.find((g) => g.id === groupId)
  const me = data.currentUserId && data.players.some((p) => p.id === data.currentUserId) ? data.currentUserId : null
  return {
    group,
    me,
    isMember: !!group && !!me && group.memberIds.includes(me),
    /** Kadro, skor ve maç bilgilerini düzenleyebilir mi? (grup yöneticisi; örnek gruplar düzenlenemez) */
    canEdit: !!group && !group.demo && !!me && group.adminIds.includes(me),
  }
}
