import themeCss from './studio-theme.css?inline';

// Vite shares this theme across the deed, application and plan entry points.
// Install it after their extracted styles so legacy entry-specific CSS cannot
// override the shared theme in production. This also avoids an unstyled flash.
function applyTheme(css: string) {
  let style = document.getElementById('deedcraft-studio-theme') as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = 'deedcraft-studio-theme';
    document.head.appendChild(style);
  }
  style.textContent = css;
}
applyTheme(themeCss);

if (import.meta.hot) import.meta.hot.accept('./studio-theme.css?inline', module => {
  if (module) applyTheme(module.default);
});
