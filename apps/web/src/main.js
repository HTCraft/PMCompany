// CSS
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import 'admin-lte/dist/css/adminlte.min.css';

// JS
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import 'admin-lte/dist/js/adminlte.min.js';

// MD
import './styles/markdown.css';

// Theme
import { initTheme, initThemeToggle } from './lib/theme.js';

// Chat
import './styles/chat.css';

// Custom
import './styles/app.css';

initTheme();
document.addEventListener('DOMContentLoaded', initThemeToggle);
