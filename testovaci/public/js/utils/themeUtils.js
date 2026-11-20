export function initTheme() {
  let theme = localStorage.getItem('theme');
  if (theme !== 'light' && theme !== 'dark') {
    theme = null;
  }
  
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    // OS preference fallback is handled by CSS, but let's check it for JS sync if needed
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  }
  
  // Sync across tabs
  window.addEventListener('storage', (e) => {
    if (e.key === 'theme') {
      if (e.newValue === 'light' || e.newValue === 'dark') {
        document.documentElement.setAttribute('data-theme', e.newValue);
      } else {
        document.documentElement.removeAttribute('data-theme');
        initTheme(); // re-eval
      }
    }
  });
}

export function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  let newTheme = 'dark';
  
  if (!currentTheme) {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      newTheme = 'light';
    } else {
      newTheme = 'dark';
    }
  } else if (currentTheme === 'dark') {
    newTheme = 'light';
  }
  
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
}
