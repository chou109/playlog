import { useState } from 'react'
import type { FormEvent } from 'react'
import { listMembers, savePreferences, setDisabled, signIn, signOut } from './api'
import type { Member, SignInMode, User } from './api'
import { RecordDialog } from './RecordDialog'
import './account.css'

const labels = {
  zh: {
    login: '登录', register: '注册', setup: '设置管理员', name: '用户名', password: '密码', again: '确认密码', code: '一次性设置码',
    hint: '在服务器项目目录运行 npm run setup，输入终端显示的设置码。15 分钟内有效。',
    claim: '管理员将接管此服务器上的原有收藏、相册和偏好。',
    registerHint: '新账号拥有独立的收藏、相册和偏好。', loginHint: '登录后，在所有设备上继续记录。',
    bad_name: '用户名为 2–32 个字，可用中英文、数字、点、横线和下划线。',
    bad_password: '密码长度为 10–128 位。', mismatch: '两次密码输入不一致。', invalid_login: '用户名或密码不正确，或该账号已被停用。',
    name_taken: '用户名已被使用。', try_later: '尝试过于频繁，请稍后再试。', setup_required: '设置码有误或已过期，请在服务器上重新生成。',
    setup_complete: '管理员已设置，请刷新页面登录。', error: '操作失败，请稍后重试。', enter: '进入游迹册', create: '创建账号',
    account: '我的账户', admin: '管理员', member: '成员', logout: '退出登录', close: '关闭', manage: '成员管理',
    empty: '还没有其他成员。', disable: '停用', enable: '启用', disabled: '已停用', manageHint: '停用会让成员退出登录，收藏数据会保留。',
  },
  en: {
    login: 'Sign in', register: 'Sign up', setup: 'Set up your admin account', name: 'Username', password: 'Password', again: 'Confirm password', code: 'One-time setup code',
    hint: 'Run npm run setup in the project folder on the server. Enter the code shown in the terminal within 15 minutes.',
    claim: 'The admin will inherit this server’s original library, photos and preferences.',
    registerHint: 'Your new account starts with a private, empty library.', loginHint: 'Sign in to access your library on any device.',
    bad_name: 'Use 2–32 letters, numbers, dots, hyphens or underscores.', bad_password: 'Use 10–128 characters.', mismatch: 'The passwords do not match.',
    invalid_login: 'Incorrect credentials or disabled account.', name_taken: 'That username is taken.', try_later: 'Too many attempts. Please try again later.',
    setup_required: 'Invalid or expired code. Generate a new code on the server.', setup_complete: 'Admin already set up. Refresh the page to sign in.',
    error: 'Something went wrong. Please try again.', enter: 'Sign in', create: 'Create account',
    account: 'My account', admin: 'Administrator', member: 'Member', logout: 'Sign out', close: 'Close', manage: 'Manage members',
    empty: 'No other members yet.', disable: 'Disable', enable: 'Enable', disabled: 'Disabled', manageHint: 'Disabling a member signs them out and preserves their library.',
  },
}

function refreshSession() {
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('playlog-account')
    channel.postMessage('changed')
    channel.close()
  }
  location.reload()
}

export function AuthScreen({ setup }: { setup: boolean }) {
  const [language, setLanguage] = useState<'zh' | 'en'>('zh')
  const [mode, setMode] = useState<SignInMode>(setup ? 'setup' : 'login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<keyof typeof labels.zh | null>(null)
  const t = labels[language]
  const login = mode === 'login'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password'))
    if (!login && data.get('again') !== password) return setError('mismatch')
    setBusy(true)
    setError(null)
    try {
      await signIn(mode, String(data.get('name')), password, setup ? String(data.get('code')) : undefined)
      if (mode === 'register' && language === 'en') await savePreferences({ language }, true).catch(() => null)
      refreshSession()
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error && Object.hasOwn(t, err.message) ? err.message as keyof typeof t : 'error')
    }
  }

  return <main className="auth-screen" lang={language}>
    <section className="auth-shell">
      <div className="auth-art">
        <strong>PL<span> / </span>PLAYLOG</strong>
        <h1>{language === 'zh' ? '游迹册' : 'Playlog'}<b>.</b></h1>
      </div>
      <div className="auth-panel">
        <div className="auth-nav">
          <small>PLAYLOG / {setup ? '01' : 'ID'}</small>
          <button type="button" onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}>{language === 'zh' ? 'English' : '中文'}</button>
        </div>
        {setup ? <h2>{t.setup}</h2> : <div className="auth-tabs">
          {(['login', 'register'] as const).map((key) => <button type="button" key={key} disabled={busy}
            aria-pressed={key === mode} onClick={() => { setMode(key); setError(null) }}>{t[key]}</button>)}
        </div>}
        <p>{setup ? t.claim : login ? t.loginHint : t.registerHint}</p>
        <form key={mode} onSubmit={submit}>
          {setup && <><label>{t.code}<input type="password" name="code" autoComplete="one-time-code" required /></label><small>{t.hint}</small></>}
          <label>{t.name}<input name="name" required minLength={2} maxLength={32} autoComplete="username" autoCapitalize="none" /></label>
          <label>{t.password}<input type="password" name="password" autoComplete={login ? 'current-password' : 'new-password'} required
            minLength={10} maxLength={128} placeholder={login ? '' : t.bad_password} /></label>
          {!login && <label>{t.again}<input type="password" name="again" autoComplete="new-password" required maxLength={128} /></label>}
          {error && <p role="alert">{t[error]}</p>}
          <button type="submit" disabled={busy}>{busy ? '…' : login ? t.enter : setup ? t.setup : t.create} <span aria-hidden="true">↗</span></button>
        </form>
      </div>
    </section>
  </main>
}

export function AccountMenu({ user, language }: { user: User; language: 'zh' | 'en' }) {
  const [open, setOpen] = useState(false)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const t = labels[language]
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFailed(false)
    try { await action() } catch { setFailed(true) } finally { setBusy(false) }
  }
  function showAccount() {
    setOpen(true)
    setFailed(false)
    if (user.role === 'admin') void run(async () => setMembers(await listMembers()))
  }
  return <>
    <button type="button" className="avatar" aria-label={t.account} title={user.name} onClick={showAccount}>{user.name[0].toUpperCase()}</button>
    {open && <RecordDialog mode="detail" title={t.account} closeLabel={t.close} onClose={() => setOpen(false)}>
      <div className="dialog-body account-body">
        <div className="account-heading"><strong>{user.name}</strong><span>{t[user.role]}</span></div>
        {user.role === 'admin' && <section>
          <h3>{t.manage}</h3>
          {members && <p>{members.length ? t.manageHint : t.empty}</p>}
          {members?.map((member) => <div key={member.id} className="account-member">
            <span>{member.name} {member.disabled && <small>· {t.disabled}</small>}</span>
            <button className="secondary-button" disabled={busy} onClick={() => void run(async () => {
              await setDisabled(member.id, !member.disabled)
              setMembers(await listMembers())
            })}>{member.disabled ? t.enable : t.disable}</button>
          </div>)}
        </section>}
        {failed && <p role="alert">{t.error}</p>}
      </div>
      <div className="modal-actions">
        <button className="primary-button" disabled={busy} onClick={() => void run(async () => { await signOut(); refreshSession() })}>{t.logout}</button>
      </div>
    </RecordDialog>}
  </>
}
