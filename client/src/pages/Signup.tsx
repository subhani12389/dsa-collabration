import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserPlus, User, Mail, Key, School, Code, ShieldAlert } from 'lucide-react';

const Signup: React.FC = () => {
  const { login, apiUrl } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    college: '',
    leetcodeHandle: ''
  });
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
      const res = await fetch(`${apiUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Registration failed');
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
      {/* Background blobs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accentPurple/25 rounded-full filter blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-pink-500/10 rounded-full filter blur-[100px] pointer-events-none"></div>

      <div className="w-full max-w-lg glass rounded-2xl p-8 shadow-2xl relative border border-darkBorder">
        <div className="text-center mb-6">
          <div className="inline-flex p-3 rounded-full bg-accentPurple/20 text-accentPurple mb-3">
            <UserPlus size={32} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-textPrimary">Create Account</h1>
          <p className="text-textMuted mt-2">Start peer-to-peer DSA collaboration rooms</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-lg mb-6 flex items-center gap-3 text-sm">
            <ShieldAlert size={20} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-textMuted mb-1.5">Username *</label>
              <div className="relative">
                <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
                <input
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  required
                  placeholder="johndoe"
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-textMuted mb-1.5">Email Address *</label>
              <div className="relative">
                <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="john@example.com"
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-textMuted mb-1.5">Password *</label>
            <div className="relative">
              <Key size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                placeholder="At least 6 characters"
                className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-textMuted mb-1.5">College Name (Optional)</label>
              <div className="relative">
                <School size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
                <input
                  type="text"
                  name="college"
                  value={formData.college}
                  onChange={handleChange}
                  placeholder="e.g. NIT Delhi"
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-textMuted mb-1.5">LeetCode Handle (Optional)</label>
              <div className="relative">
                <Code size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
                <input
                  type="text"
                  name="leetcodeHandle"
                  value={formData.leetcodeHandle}
                  onChange={handleChange}
                  placeholder="e.g. john_codes"
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg py-2 pl-10 pr-4 text-textPrimary placeholder:text-textMuted/60 focus:outline-none focus:border-accentPurple transition-all"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accentPurple hover:bg-accentPurpleHover disabled:bg-accentPurple/50 text-textPrimary font-medium py-2.5 rounded-lg mt-4 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-accentPurple/25"
          >
            {loading ? 'Creating Account...' : 'Sign Up'}
          </button>
        </form>

        <p className="text-center text-sm text-textMuted mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-accentPurple hover:underline font-semibold">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Signup;
