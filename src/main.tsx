import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/fraunces/500.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/700.css';
import '@fontsource/fraunces/500-italic.css';
import '@fontsource/caveat/500.css';
import '@fontsource/caveat/600.css';
import './styles/tokens.css';
import './styles/app.css';
import { initPreventAppZoom } from './lib/preventAppZoom';
import { applyAppTheme, getSavedTheme, initThemeColorSync } from './lib/theme';
import App from './App';

applyAppTheme(getSavedTheme());
initThemeColorSync();
initPreventAppZoom();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
