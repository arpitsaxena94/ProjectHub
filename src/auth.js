import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

function createLocalAuthClient() {
  const TOKEN_KEY = 'projecthub:local-token';
  async function request(path, body) {
    const response = await fetch('/api/local-auth/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { error: { message: data.error || 'Local sign-in failed.' } };
    localStorage.setItem(TOKEN_KEY, data.token);
    return { data };
  }
  function currentSession() {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return { data: { session: null } };
    try {
      const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')));
      if (!payload.sub || payload.exp * 1000 <= Date.now()) {
        localStorage.removeItem(TOKEN_KEY);
        return { data: { session: null } };
      }
      return { data: { session: { user: { id: payload.sub, email: payload.email || '', name: payload.name || '' } } } };
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      return { data: { session: null } };
    }
  }
  return {
    getSession: async () => currentSession(),
    token: async () => ({ data: { token: localStorage.getItem(TOKEN_KEY) } }),
    signUp: { email: async ({ email, password, name }) => request('signup', { email, password, name }) },
    signIn: { email: async ({ email, password }) => request('signin', { email, password }) },
    signOut: async () => { localStorage.removeItem(TOKEN_KEY); return { data: { success: true } }; }
  };
}
export const authClient = import.meta.env.VITE_LOCAL_MODE === 'true'
  ? createLocalAuthClient()
  : createAuthClient(import.meta.env.VITE_NEON_AUTH_URL, { adapter: BetterAuthReactAdapter() });
