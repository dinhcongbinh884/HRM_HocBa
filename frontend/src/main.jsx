import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import DialogHost from './components/DialogHost';
import './styles/tokens.css';
import './styles/base.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <DialogHost />
  </React.StrictMode>
);
