"use client";

import { ThemeToggle } from "@/components/ui/ThemeToggle";

import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Lock, Mail, Eye, EyeOff, ArrowRight } from 'lucide-react'
import { useAppStore } from '@/store/appStore'
import { BrandLogo } from '@/components/ui/BrandLogo'

export default function Login() {
  const [email, setEmail] = useState('')
  const [show,setShow] = useState(false)
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const setUser = useAppStore(state => state.setUser)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();if(loading)return
    setLoading(true)
    setError('')
    
    // Attempt Supabase Auth
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      setError(error.message || "Invalid login credentials")
    } else if (data.user) {
      setUser(data.user)
    }
    
    setLoading(false)
  }

  return (
    <main className="sign-in">
      <div className="sign-shell">
        <ThemeToggle />
        <aside className="sign-art" aria-label="RAM Finance">
          <BrandLogo />
          <div className="journal-stack" aria-hidden="true">
            <div className="journal rear"></div>
            <div className="journal front">
              <div className="book-logo"><BrandLogo showText={false}/></div>
              <div className="book-title">RAM Finance<small>Loan passbook</small></div>
              <div className="book-band"></div>
            </div>
          </div>
          <p>Loans, collections<br/>and daily accounts.</p>
        </aside>
        <section className="sign-fields">
          <div>
            <h1>Welcome back</h1>
            <p>Sign in to access your dashboard</p>
          <form className="space-y-6" onSubmit={handleLogin}>
            {error && (
              <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-600 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email address
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail size={18} className="text-slate-400" />
                </div>
                <input
                  type="email" id="email" autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm outline-none transition-all"
                  placeholder="you@company.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock size={18} className="text-slate-400" />
                </div>
                <input
                  type={show?"text":"password"} id="password" autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm outline-none transition-all"
                  placeholder="Enter password" style={{paddingRight:48}}
                /><button aria-label={show?'Hide password':'Show password'} type="button" className="absolute right-0 inset-y-0 px-3 text-slate-600" onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
              </div>
            </div>


            <div>
              <button
                type="submit"
                aria-busy={loading} disabled={loading}
                className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-md shadow-indigo-200 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all active:scale-[0.98]"
              >
                {loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={18}/>
              </button>
            </div>
          </form>
          <details><summary>Forgot password?</summary>
            <p>Contact your RAM Finance administrator to reset your password.</p>
          </details>
          </div>
        </section>
      </div>
    </main>
  )
}
