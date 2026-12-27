// The page has the theme that was chosen in the app. Dark is the default.
try { if (localStorage.getItem('fuzzcircuit.theme') === 'light') document.documentElement.style.colorScheme = 'light'; } catch { /* Dark is fine. */ }
