import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import { AuthProvider } from './lib/auth.jsx';
import { Feedback } from './components/feedback.jsx';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Feedback><AuthProvider><App /></AuthProvider></Feedback>
    </BrowserRouter>
  </StrictMode>,
);
