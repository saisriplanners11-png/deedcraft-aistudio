import React from 'react';
import { setUiLanguage, useUiLanguage } from './store';

export function LanguageToggle() {
  const language = useUiLanguage();
  return <button type="button" className="ui-language-toggle" role="switch" aria-label={language === 'te' ? 'అప్లికేషన్ భాష: తెలుగు. ఆంగ్లానికి మార్చండి' : 'Application language: English. Switch to Telugu'} aria-checked={language === 'te'} data-language={language} onClick={() => setUiLanguage(language === 'en' ? 'te' : 'en')} translate="no">
    <span className="ui-language-thumb" aria-hidden="true" />
    <span className="ui-language-choice" lang="en" aria-hidden="true">English</span>
    <span className="ui-language-choice" lang="te" aria-hidden="true">తెలుగు</span>
  </button>;
}
