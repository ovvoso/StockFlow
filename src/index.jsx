import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/forms.css';
import './styles/onboarding.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
