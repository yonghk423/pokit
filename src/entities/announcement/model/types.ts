export type AnnouncementLocale = 'ko' | 'en' | 'ja' | 'zh-TW';

export type AnnouncementPriority = 'info' | 'important' | 'force';

export type AnnouncementSummary = {
  id: string;
  locale: AnnouncementLocale;
  title: string;
  priority: AnnouncementPriority;
  publishedAt: string;
  expiresAt: string | null;
};

export type Announcement = AnnouncementSummary & {
  body: string;
  linkUrl: string | null;
};
