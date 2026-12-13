import { createAuthClient } from 'better-auth/react';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export const authClient = createAuthClient({
  baseURL: API_BASE || window.location.origin,
  fetchOptions: {
    credentials: 'include',
  },
});
