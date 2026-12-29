import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { BASE_URL } from '../../config/api';

export const cn = (...inputs) => twMerge(clsx(inputs));

export const getImageUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const cleanBase = BASE_URL.replace(/\/+$/, '');
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return `${cleanBase}${cleanPath}`;
};


// Keep static utility lists for filter labels only
export const appsList = [
  { id: 1, name: "Chrome" },
  { id: 2, name: "VS Code" },
  { id: 3, name: "Figma" },
  { id: 4, name: "Slack" },
  { id: 5, name: "Excel" }
];

export const tasksList = [
  { id: 1, name: "Development" },
  { id: 2, name: "Meeting" },
  { id: 3, name: "Design" },
  { id: 4, name: "Documentation" }
];

export const screenshotTypesList = [
  { id: 1, name: "Automatic" },
  { id: 2, name: "Manual" }
];

export const productivityTypesList = [
  { id: 1, name: "Productive" },
  { id: 2, name: "Neutral" },
  { id: 3, name: "Unproductive" }
];

export const categoryList = [
  { id: 1, name: "Work" },
  { id: 2, name: "Break" },
  { id: 3, name: "Personal" }
];

export const getAppIcon = (appName) => {
  const lower = (appName || '').toLowerCase();
  if (lower.includes('figma') || lower.includes('sketch')) return '🎨';
  if (lower.includes('code') || lower.includes('studio') || lower.includes('terminal')) return '💻';
  if (lower.includes('slack') || lower.includes('chat') || lower.includes('teams')) return '💬';
  if (lower.includes('sheet') || lower.includes('excel')) return '📊';
  if (lower.includes('doc') || lower.includes('word') || lower.includes('notion')) return '📝';
  if (lower.includes('facebook') || lower.includes('steam') || lower.includes('youtube')) return '🌐';
  return '🖥️';
};
