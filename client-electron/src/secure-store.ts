import Store from 'electron-store';
import { storeConfig } from './store-config.js';
import type { SecureStore } from './types.js';

export const secureStore = new Store(storeConfig) as unknown as SecureStore;
