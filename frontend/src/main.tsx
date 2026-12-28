import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { buildProductionFrontendContainer } from './container.ts';
import './index.css';
import { App } from './ui/app/App.tsx';

const container = buildProductionFrontendContainer(import.meta.env.VITE_API_BASE_URL ?? '');
container.pwa.init();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={container} />
  </StrictMode>,
);
