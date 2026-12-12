/** Anzeige der automatischen Gruppen: Symbol, Name, Erklärung und Text für eine leere Ansicht. */
import { SMART_RULES, type SmartView } from '../domain/smartViews';
import { t } from '../i18n';

interface SmartMeta {
  icon: string;
  label: () => string;
  title: () => string;
  empty: () => string;
}

export const SMART_META: Record<SmartView, SmartMeta> = {
  frequent: {
    icon: 'fa-solid fa-fire',
    label: () => t('smartFrequent'),
    title: () => t('smartFrequentTitle', SMART_RULES.frequentMinVisits),
    empty: () => t('smartFrequentEmpty')
  },
  recent: {
    icon: 'fa-solid fa-clock-rotate-left',
    label: () => t('smartRecent'),
    title: () => t('smartRecentTitle', SMART_RULES.recentDays),
    empty: () => t('smartRecentEmpty')
  },
  home: {
    icon: 'fa-solid fa-house-signal',
    label: () => t('smartHome'),
    title: () => t('smartHomeTitle'),
    empty: () => t('smartHomeEmpty')
  },
  inbox: {
    icon: 'fa-solid fa-inbox',
    label: () => t('smartInbox'),
    title: () => t('smartInboxTitle', SMART_RULES.inboxDays),
    empty: () => t('smartInboxEmpty')
  }
};
