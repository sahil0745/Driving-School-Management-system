import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import { AuthProvider } from './lib/auth.jsx';
import { ThemeProvider } from './lib/theme.jsx';
import { Feedback } from './components/feedback.jsx';
import App, { prepare } from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider><Feedback><AuthProvider prepare={prepare}><App /></AuthProvider></Feedback></ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
