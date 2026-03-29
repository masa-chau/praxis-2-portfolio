'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import Link from 'next/link';
import { IoAccessibility, IoClose, IoVolumeHigh, IoStop, IoWarning } from 'react-icons/io5';
import { HiLanguage } from 'react-icons/hi2';
import { RiFontSize } from 'react-icons/ri';
import { TbTextSize } from 'react-icons/tb';
import { ImSpinner8 } from 'react-icons/im';

// ============================================
// TYPES
// ============================================

type Language = 'en' | 'fr' | 'es' | 'ja' | 'de' | 'zh';
type FontSize = 'small' | 'medium' | 'large' | 'xlarge';

// Original English content (source of truth)
const originalContent = {
  nav: {
    home: 'Home',
    about: 'About',
    projects: 'Projects',
    contact: 'Contact',
    portfolio: 'Engineering Studio Portfolio',
  },
  portfolio: {
    sectionLabel: 'ENGINEERING STUDIO PORTFOLIO',
    title: 'My Position in Context',
    paragraph1:
      'I approach engineering design as creating systems that are informed by humans and made for humans. As emerging technologies become more accessible, I believe we are becoming less conscious of their broader human implications. Consequently, my core design principle is simple:',
    coreDesignPrinciple: 'engineer for humans.',
    paragraph2:
      "Human-centric design has resulted in several design projects that were recommended by, and made directly for, the people involved. When I create projects, I consider who I am designing for and value the group or individual's perspective chiefly. If a design is intended for a diverse community, I place strong emphasis on accessibility within the community.",
    paragraph3:
      "As a result, this portfolio shows how humans are considered throughout my design process. This portfolio is an engineering design in itself and will be presented to a diverse community. Thus, the portfolio's layout was designed to be consumable by a broad audience through the implementation of several accessibility features.",
    paragraph4:
      'The CTMFs I emphasize through the portfolio are framing, diverging, converging, and representing.',
    paragraph5:
      'As a human, I have biases, and as an engineer, it is essential to be aware of them. To mitigate these biases, I actively consider stakeholder perspectives, iterate on and revisit decisions, use quantitative criteria, and intentionally challenge my assumptions. Throughout the portfolio, I will show when I used these methods to mitigate bias, and how they worked for me.',
  },
  accessibility: {
    title: 'Accessibility',
    textToSpeech: 'Text to Speech',
    play: 'Read Page',
    stop: 'Stop',
    language: 'Language',
    fontSize: 'Font Size',
    small: 'S',
    medium: 'M',
    large: 'L',
    extraLarge: 'XL',
    dyslexiaFont: 'Dyslexia-Friendly Font',
    on: 'On',
    off: 'Off',
  },
};

type ContentType = typeof originalContent;

// ============================================
// TRANSLATION CACHE (localStorage)
// ============================================

function getCachedTranslation(lang: Language): ContentType | null {
  if (typeof window === 'undefined') return null;
  const cached = localStorage.getItem(`translation_deepl_${lang}`);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (parsed.timestamp && Date.now() - parsed.timestamp < 30 * 24 * 60 * 60 * 1000) {
        console.log(`📦 Using cached translation for ${lang}`);
        return parsed.content;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function setCachedTranslation(lang: Language, content: ContentType) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(
    `translation_deepl_${lang}`,
    JSON.stringify({ content, timestamp: Date.now() })
  );
  console.log(`💾 Cached translation for ${lang}`);
}

// ============================================
// TRANSLATION FUNCTION
// ============================================

async function translateText(text: string, targetLang: string): Promise<string> {
  console.log(`🔄 Calling API for: "${text.substring(0, 30)}..." → ${targetLang}`);
  
  try {
    const response = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLang }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      console.error(`❌ API Error:`, data);
      throw new Error(data.error || 'Translation failed');
    }

    console.log(`✅ Received: "${data.translatedText.substring(0, 30)}..."`);
    return data.translatedText;
  } catch (error) {
    console.error('❌ Translation fetch error:', error);
    throw error; // Re-throw so we can show error to user
  }
}

// Batch translate all strings
async function translateObject<T extends object>(
  obj: T,
  targetLang: string,
  onProgress?: (current: number, total: number) => void
): Promise<T> {
  const allStrings: string[] = [];
  const stringPaths: string[][] = [];

  function collectStrings(o: unknown, path: string[] = []) {
    if (typeof o === 'string') {
      allStrings.push(o);
      stringPaths.push([...path]);
    } else if (typeof o === 'object' && o !== null) {
      for (const [key, value] of Object.entries(o)) {
        collectStrings(value, [...path, key]);
      }
    }
  }

  collectStrings(obj);
  console.log(`📝 Found ${allStrings.length} strings to translate`);

  const translations: string[] = [];
  
  for (let i = 0; i < allStrings.length; i++) {
    const translated = await translateText(allStrings[i], targetLang);
    translations.push(translated);
    
    if (onProgress) {
      onProgress(i + 1, allStrings.length);
    }
    
    // Small delay to avoid rate limiting
    if (i < allStrings.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }

  // Reconstruct object with translations
  const result = JSON.parse(JSON.stringify(obj));
  stringPaths.forEach((path, idx) => {
    let current: Record<string, unknown> = result;
    for (let i = 0; i < path.length - 1; i++) {
      current = current[path[i]] as Record<string, unknown>;
    }
    current[path[path.length - 1]] = translations[idx];
  });

  return result as T;
}

// ============================================
// ACCESSIBILITY CONTEXT
// ============================================

interface AccessibilityContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  dyslexiaFont: boolean;
  setDyslexiaFont: (enabled: boolean) => void;
  content: ContentType;
  isTranslating: boolean;
  translationProgress: { current: number; total: number } | null;
  translationError: string | null;
  isSpeaking: boolean;
  speak: (text: string) => void;
  stopSpeaking: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextType | null>(null);

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return context;
}

function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');
  const [fontSize, setFontSize] = useState<FontSize>('medium');
  const [dyslexiaFont, setDyslexiaFont] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [content, setContent] = useState<ContentType>(originalContent);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationProgress, setTranslationProgress] = useState<{ current: number; total: number } | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const setLanguage = useCallback(async (lang: Language) => {
    console.log(`🌍 Switching language to: ${lang}`);
    setTranslationError(null);
    setLanguageState(lang);

    if (lang === 'en') {
      setContent(originalContent);
      setTranslationProgress(null);
      return;
    }

    // Check cache first
    const cached = getCachedTranslation(lang);
    if (cached) {
      setContent(cached);
      return;
    }

    // Translate via DeepL API
    setIsTranslating(true);
    setTranslationProgress({ current: 0, total: 1 });

    try {
      const translated = await translateObject(
        originalContent,
        lang,
        (current, total) => setTranslationProgress({ current, total })
      );

      setContent(translated);
      setCachedTranslation(lang, translated);
      console.log(`✅ Translation complete for ${lang}`);
    } catch (error) {
      console.error('❌ Translation failed:', error);
      setTranslationError(error instanceof Error ? error.message : 'Translation failed');
      // Keep current content on error
    } finally {
      setIsTranslating(false);
      setTranslationProgress(null);
    }
  }, []);

  const speak = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);

      const langMap: Record<Language, string> = {
        en: 'en-US',
        fr: 'fr-FR',
        es: 'es-ES',
        ja: 'ja-JP',
        de: 'de-DE',
        zh: 'zh-CN',
      };
      utterance.lang = langMap[language];
      utterance.rate = 0.9;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    }
  };

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  useEffect(() => {
    const sizeMap: Record<FontSize, string> = {
      small: '14px',
      medium: '16px',
      large: '18px',
      xlarge: '20px',
    };
    document.documentElement.style.fontSize = sizeMap[fontSize];
  }, [fontSize]);

  useEffect(() => {
    if (dyslexiaFont) {
      document.documentElement.classList.add('dyslexia-font');
    } else {
      document.documentElement.classList.remove('dyslexia-font');
    }
  }, [dyslexiaFont]);

  return (
    <AccessibilityContext.Provider
      value={{
        language,
        setLanguage,
        fontSize,
        setFontSize,
        dyslexiaFont,
        setDyslexiaFont,
        content,
        isTranslating,
        translationProgress,
        translationError,
        isSpeaking,
        speak,
        stopSpeaking,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

// ============================================
// ACCESSIBILITY PANEL
// ============================================

function AccessibilityPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const {
    language,
    setLanguage,
    fontSize,
    setFontSize,
    dyslexiaFont,
    setDyslexiaFont,
    content,
    isTranslating,
    translationProgress,
    translationError,
    isSpeaking,
    speak,
    stopSpeaking,
  } = useAccessibility();

  const t = content.accessibility;

  const speakPageContent = () => {
    const pageContent = [
      content.portfolio.title,
      content.portfolio.paragraph1,
      content.portfolio.coreDesignPrinciple,
      content.portfolio.paragraph2,
      content.portfolio.paragraph3,
      content.portfolio.paragraph4,
      content.portfolio.paragraph5,
    ].join('. ');
    speak(pageContent);
  };

  // Languages supported by DeepL
  const languages: { code: Language; nativeName: string; flag: string }[] = [
    { code: 'en', nativeName: 'English', flag: '🇬🇧' },
    { code: 'fr', nativeName: 'Français', flag: '🇫🇷' },
    { code: 'es', nativeName: 'Español', flag: '🇪🇸' },
    { code: 'ja', nativeName: '日本語', flag: '🇯🇵' },
    { code: 'de', nativeName: 'Deutsch', flag: '🇩🇪' },
    { code: 'zh', nativeName: '中文', flag: '🇨🇳' },
  ];

  const fontSizes: { value: FontSize; label: string }[] = [
    { value: 'small', label: t.small },
    { value: 'medium', label: t.medium },
    { value: 'large', label: t.large },
    { value: 'xlarge', label: t.extraLarge },
  ];

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`
          fixed bottom-6 right-6 z-[200] w-14 h-14 rounded-full
          bg-white border border-black/10 shadow-lg
          flex items-center justify-center
          hover:shadow-xl hover:scale-105 transition-all duration-200
          ${isTranslating ? 'animate-pulse' : ''}
        `}
        aria-label="Toggle accessibility panel"
      >
        {isOpen ? (
          <IoClose size={24} className="text-zinc-700" />
        ) : (
          <IoAccessibility size={24} className="text-zinc-700" />
        )}
      </button>

      {/* Panel */}
      <div
        className={`
          fixed bottom-24 right-6 z-[199] w-80
          rounded-3xl border border-black/10 bg-white shadow-2xl
          transition-all duration-300 ease-out overflow-hidden
          ${isOpen ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-4 scale-95 pointer-events-none'}
        `}
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-zinc-900">{t.title}</h3>
            {isTranslating && translationProgress && (
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <ImSpinner8 className="animate-spin" size={14} />
                <span>
                  {translationProgress.current}/{translationProgress.total}
                </span>
              </div>
            )}
          </div>

          {/* Error Message */}
          {translationError && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2">
              <IoWarning className="text-red-500 shrink-0 mt-0.5" size={16} />
              <div className="text-xs text-red-700">
                <div className="font-medium">Translation Error</div>
                <div className="mt-0.5 opacity-80">{translationError}</div>
              </div>
            </div>
          )}

          {/* Translation Progress Bar */}
          {isTranslating && translationProgress && (
            <div className="mb-4">
              <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-zinc-900 transition-all duration-300 ease-out"
                  style={{
                    width: `${(translationProgress.current / translationProgress.total) * 100}%`,
                  }}
                />
              </div>
              <div className="text-[10px] text-zinc-400 mt-1 text-center">
                Translating with DeepL...
              </div>
            </div>
          )}

          {/* Text to Speech */}
          <div className="mb-6">
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-700 mb-3">
              <IoVolumeHigh size={18} />
              {t.textToSpeech}
            </div>
            <div className="flex gap-2">
              {isSpeaking ? (
                <button
                  onClick={stopSpeaking}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-colors text-sm font-medium"
                >
                  <IoStop size={16} />
                  {t.stop}
                </button>
              ) : (
                <button
                  onClick={speakPageContent}
                  disabled={isTranslating}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <IoVolumeHigh size={16} />
                  {t.play}
                </button>
              )}
            </div>
          </div>

          {/* Language */}
          <div className="mb-6">
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-700 mb-3">
              <HiLanguage size={18} />
              {t.language}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => setLanguage(lang.code)}
                  disabled={isTranslating}
                  className={`
                    px-3 py-2 rounded-xl text-sm transition-all font-medium
                    disabled:opacity-50 disabled:cursor-not-allowed
                    flex items-center justify-center gap-2
                    ${
                      language === lang.code
                        ? 'bg-zinc-900 text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }
                  `}
                >
                  <span>{lang.flag}</span>
                  <span>{lang.nativeName}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Font Size */}
          <div className="mb-6">
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-700 mb-3">
              <RiFontSize size={18} />
              {t.fontSize}
            </div>
            <div className="flex gap-2">
              {fontSizes.map((size) => (
                <button
                  key={size.value}
                  onClick={() => setFontSize(size.value)}
                  className={`
                    flex-1 px-2 py-2 rounded-xl text-sm font-medium transition-all
                    ${
                      fontSize === size.value
                        ? 'bg-zinc-900 text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }
                  `}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dyslexia Font */}
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-700 mb-3">
              <TbTextSize size={18} />
              {t.dyslexiaFont}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setDyslexiaFont(false)}
                className={`
                  flex-1 px-4 py-2 rounded-xl text-sm font-medium transition-all
                  ${!dyslexiaFont ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}
                `}
              >
                {t.off}
              </button>
              <button
                onClick={() => setDyslexiaFont(true)}
                className={`
                  flex-1 px-4 py-2 rounded-xl text-sm font-medium transition-all
                  ${dyslexiaFont ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}
                `}
              >
                {t.on}
              </button>
            </div>
          </div>

          {/* Powered by DeepL badge */}
          <div className="mt-6 pt-4 border-t border-zinc-100">
            <div className="text-[10px] text-zinc-400 text-center">
              Translations powered by{' '}
              <a
                href="https://www.deepl.com"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-zinc-600"
              >
                DeepL
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ============================================
// NAVIGATION
// ============================================

function Navigation() {
  const { content, isTranslating } = useAccessibility();

  return (
    <nav className="w-full flex items-center justify-end gap-x-6 px-6 py-4 bg-white/75 backdrop-blur-md fixed top-0 left-0 z-50 border-b border-slate-200/50 shadow-sm">
      <Link href="/#home" className="text-slate-600 hover:text-slate-900 transition-colors duration-200 text-sm">
        {content.nav.home}
      </Link>
      <Link href="/#about" className="text-slate-600 hover:text-slate-900 transition-colors duration-200 text-sm">
        {content.nav.about}
      </Link>
      <Link href="/#projects" className="text-slate-600 hover:text-slate-900 transition-colors duration-200 text-sm">
        {content.nav.projects}
      </Link>
      <Link href="/#contact" className="text-slate-600 hover:text-slate-900 transition-colors duration-200 text-sm">
        {content.nav.contact}
      </Link>
      <span className={`text-slate-900 font-semibold text-sm transition-opacity ${isTranslating ? 'opacity-50' : ''}`}>
        {content.nav.portfolio}
      </span>
    </nav>
  );
}

// ============================================
// PORTFOLIO CONTENT
// ============================================

function PortfolioContent() {
  const { content, isTranslating } = useAccessibility();

  return (
    <main className="min-h-dvh bg-gradient-to-br from-slate-50 via-white to-slate-50/50 px-6 py-24 text-slate-900">
      <div className={`mx-auto max-w-5xl transition-opacity duration-300 ${isTranslating ? 'opacity-50' : ''}`}>
        <section>
          <div className="font-mono text-xs text-zinc-500 mb-2">
            {content.portfolio.sectionLabel}
          </div>

          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight">
            {content.portfolio.title}
          </h1>

          <div className="mt-5 rounded-3xl border border-black/10 bg-white p-6 shadow-sm">
            <div className="space-y-5 text-[15px] leading-7 text-zinc-700">
              <p>
                {content.portfolio.paragraph1}
                <span className="block text-3xl md:text-4xl font-semibold tracking-tight text-zinc-900 text-center my-4">
                  {content.portfolio.coreDesignPrinciple}
                </span>
              </p>
              <p>{content.portfolio.paragraph2}</p>
              <p>{content.portfolio.paragraph3}</p>
              <p>{content.portfolio.paragraph4}</p>
              <p>{content.portfolio.paragraph5}</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

// ============================================
// MAIN PAGE
// ============================================

export default function PortfolioPage() {
  return (
    <AccessibilityProvider>
      <style jsx global>{`
        @import url('https://fonts.cdnfonts.com/css/opendyslexic');
        
        .dyslexia-font,
        .dyslexia-font * {
          font-family: 'OpenDyslexic', sans-serif !important;
          letter-spacing: 0.05em;
          word-spacing: 0.1em;
          line-height: 1.8 !important;
        }
      `}</style>

      <Navigation />
      <PortfolioContent />
      <AccessibilityPanel />
    </AccessibilityProvider>
  );
}