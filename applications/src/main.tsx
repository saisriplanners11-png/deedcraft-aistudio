import { AccountGate } from '../../account-gate';
import {createRoot} from 'react-dom/client';
import App from './App';
import './index.css';
import '../../studio-theme';

createRoot(document.getElementById('root')!).render(<AccountGate><App /></AccountGate>);
