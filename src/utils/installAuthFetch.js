import { API_BASE_URL } from '../config/api';

const TOKEN_KEY = 'medpractice_auth_token';
const SESSION_KEY = 'medpractice_auth_session';

/** Adds the login token to every API request and sends expired sessions back to /login */
const originalFetch = window.fetch.bind(window);

window.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input?.url || String(input);
  if (!url.startsWith(API_BASE_URL)) return originalFetch(input, init);

  const token = window.localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);

  const res = await originalFetch(input, { ...init, headers });
  const hadSession = token || window.localStorage.getItem(SESSION_KEY);
  if (res.status === 401 && hadSession && !url.includes('/auth/')) {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(SESSION_KEY);
    window.location.assign('/login');
  }
  return res;
};
