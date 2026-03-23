import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Dumbbell, Mail, Lock, Eye, EyeOff, UserPlus, LogIn, Zap } from 'lucide-react'

export default function AuthPage() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (mode === 'register' && password !== confirm) {
      return setError('Les mots de passe ne correspondent pas')
    }
    setLoading(true)
    try {
      if (mode === 'login') await login(email, password)
      else await register(email, password)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const isLogin = mode === 'login'

  return (
    <div
      className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center px-4"
      style={{ background: 'var(--bg)' }}
    >
      {/* Logo */}
      <div className="flex flex-col items-center mb-10">
        <div
          className="w-20 h-20 rounded-3xl flex items-center justify-center mb-4"
          style={{ background: 'linear-gradient(135deg, var(--accent), var(--blue))', boxShadow: '0 0 40px var(--accent-glow)' }}
        >
          <Dumbbell size={38} color="#fff" />
        </div>
        <h1 className="text-3xl font-black tracking-tight" style={{ color: 'var(--text)' }}>
          365 Pour Percer
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
          Ton coach fitness personnel
        </p>
      </div>

      {/* Card */}
      <div
        className="w-full max-w-sm rounded-3xl p-8"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        {/* Tab switcher */}
        <div
          className="flex rounded-2xl p-1 mb-8"
          style={{ background: 'var(--surface-2)' }}
        >
          {[
            { key: 'login', label: 'Connexion', Icon: LogIn },
            { key: 'register', label: 'Inscription', Icon: UserPlus },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => { setMode(key); setError('') }}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all"
              style={{
                background: mode === key ? 'var(--accent)' : 'transparent',
                color: mode === key ? '#000' : 'var(--text-2)',
              }}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Email */}
          <div>
            <label className="block text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>
              Email
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-2)' }} />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                placeholder="ton@email.com"
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl text-sm outline-none transition-all"
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>
              Mot de passe
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-2)' }} />
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Min. 6 caractères"
                className="w-full pl-11 pr-12 py-3.5 rounded-2xl text-sm outline-none transition-all"
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
              <button
                type="button"
                onClick={() => setShowPw(s => !s)}
                className="absolute right-4 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-2)' }}
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Confirm password (register only) */}
          {!isLogin && (
            <div>
              <label className="block text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>
                Confirmer le mot de passe
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-2)' }} />
                <input
                  type={showPw ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  required
                  placeholder="Même mot de passe"
                  className="w-full pl-11 pr-4 py-3.5 rounded-2xl text-sm outline-none transition-all"
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                  onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                  onBlur={e => e.target.style.borderColor = 'var(--border)'}
                />
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div
              className="px-4 py-3 rounded-2xl text-sm font-medium"
              style={{ background: 'rgba(255,77,109,0.12)', color: 'var(--red)', border: '1px solid rgba(255,77,109,0.25)' }}
            >
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-2xl font-bold text-base flex items-center justify-center gap-2 mt-2 transition-all"
            style={{
              background: loading ? 'var(--surface-2)' : 'var(--accent)',
              color: loading ? 'var(--text-2)' : '#000',
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: loading ? 'none' : '0 0 24px var(--accent-glow)',
            }}
          >
            {loading ? (
              <span className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Zap size={18} />
                {isLogin ? 'Se connecter' : 'Créer mon compte'}
              </>
            )}
          </button>
        </form>
      </div>

      <p className="mt-6 text-xs" style={{ color: 'var(--text-3)' }}>
        Tes données sont stockées localement et sécurisées.
      </p>
    </div>
  )
}
