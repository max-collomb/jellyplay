import type { Auth, WindowState } from './types.js';

type Context = {
  auth: Auth;
  windowState: WindowState;
  uploadUrl: string;
  mpvPath: string;
  mpvBusy?: 'playing' | 'updating';
  mpvIpcSocket: string;
};

export const ctx: Context = {
  auth: {
    username: '',
    password: '',
  },
  windowState: {
    x: 0,
    y: 0,
    width: 1200,
    height: 800,
    isMaximized: false,
  },
  uploadUrl: '',
  mpvPath: '',
  mpvIpcSocket: '',
};
