import { useState, useEffect } from 'react';
import {
  Bookmark,
  Clock,
  Compass,
  Globe,
  Layers,
  Loader2,
  Search,
  Settings,
} from 'lucide-react';
import { isInternalUrl, isSearchUrl } from '../utils/url';

interface TabFaviconProps {
  url: string;
  favicon?: string;
  loading?: boolean;
  className?: string;
}

export function TabFavicon({ url, favicon, loading = false, className = 'w-4 h-4' }: TabFaviconProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [favicon, url]);

  if (loading) {
    return <Loader2 className={`${className} animate-spin text-blue-600 dark:text-blue-400 shrink-0`} />;
  }

  if (isInternalUrl(url)) {
    const lower = url.toLowerCase();
    if (isSearchUrl(lower)) return <Search className={`${className} text-blue-600 dark:text-blue-400 shrink-0`} />;
    if (lower === 'aperture://bookmarks') return <Bookmark className={`${className} text-slate-600 dark:text-slate-300 shrink-0`} />;
    if (lower === 'aperture://history') return <Clock className={`${className} text-slate-600 dark:text-slate-300 shrink-0`} />;
    if (lower === 'aperture://settings') return <Settings className={`${className} text-slate-600 dark:text-slate-300 shrink-0`} />;
    if (lower === 'aperture://nested') return <Layers className={`${className} text-blue-600 dark:text-blue-400 shrink-0`} />;
    return <Compass className={`${className} text-blue-600 dark:text-blue-400 shrink-0`} />;
  }

  if (favicon && !imgFailed) {
    return (
      <img
        src={favicon}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} rounded-[3px] object-contain shrink-0`}
      />
    );
  }

  return <Globe className={`${className} text-slate-500 dark:text-slate-400 shrink-0`} />;
}
