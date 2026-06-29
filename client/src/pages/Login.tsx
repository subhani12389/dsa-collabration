import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogIn, Key, Mail, ShieldAlert } from 'lucide-react';

const Login: React.FC = () => {
  const { login, apiUrl } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({ usernameOrEmail: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Login failed');
      }

      login(data.token, data.user);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-darkBg flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background blobs for premium aesthetic */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accentPurple/25 rounded-full filter blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-pink-500/10 rounded-full filter blur-[100px] pointer-events-none"></div>

      <div className="w-full max-w-md glass rounded-2xl p-8 shadow-2xl relative border border-darkBorder">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 rounded-full bg-accentPurple/20 text-accentPurple mb-3">
            <LogIn size={32} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-textPrimary">Welcome Back</h1>
          <p className="text-textMuted mt-2">Log in to collaborate on LeetCode & DSA problems</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-lg mb-6 flex items-center gap-3 text-sm">
            <ShieldAlert size={20} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-textMuted mb-2">Username or Email</label>
            <div className="relative">
              <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input
                type="text"
                name="usernameOrEmail"
                value={formData.usernameOrEmail}
                onChange={handleChange}
                required
                placeholder="Enter username or email"
                className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2.5 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-textMuted mb-2">Password</label>
            <div className="relative">
              <Key size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                placeholder="Enter password"
                className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2.5 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accentPurple hover:bg-accentPurpleHover disabled:bg-accentPurple/50 text-textPrimary font-medium py-3 rounded-lg mt-2 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-accentPurple/25"
          >
            {loading ? 'Logging in...' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-sm text-textMuted mt-6">
          Don't have an account?{' '}
          <Link to="/signup" className="text-accentPurple hover:underline font-semibold">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
};

export const LoginWithExport = Login;
export default Login;
