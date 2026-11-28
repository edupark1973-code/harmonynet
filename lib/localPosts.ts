import { collection, getDocs, query, where } from 'firebase/firestore';
import { getDb, isFirebaseConfigured } from '@/lib/firebase';
import { DEFAULT_FALLBACK_IMAGE } from '@/lib/wp';
import { NormalizedPost } from '@/types/post';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character] || character);
}

function linkifyText(value: string) {
  return value.split(/(\s+)/).map((token) => {
    const match = token.match(/^(https?:\/\/|www\.)([^\s<]+)$/i);
    if (!match) return token;
    const trailing = token.match(/[.,!?;:)]$/)?.[0] || '';
    const cleanToken = trailing ? token.slice(0, -1) : token;
    const href = cleanToken.toLowerCase().startsWith('www.') ? `https://${cleanToken}` : cleanToken;
    return `<a href="${href}" target="_blank" rel="noopener noreferrer">${cleanToken}</a>${trailing}`;
  }).join('');
}

function formatArticleText(value: string): string {
  const match = /\[(굵게|큰글)\]([\s\S]*?)\[\/\1\]/.exec(value);
  if (!match || match.index === undefined) return linkifyText(escapeHtml(value).replace(/\n/g, '<br />'));
  const tag = match[1] === '굵게' ? 'strong' : 'span class="local-article-large"';
  const closingTag = match[1] === '굵게' ? 'strong' : 'span';
  return formatArticleText(value.slice(0, match.index)) + `<${tag}>${formatArticleText(match[2])}</${closingTag}>` + formatArticleText(value.slice(match.index + match[0].length));
}

function toDateString(value: unknown) {
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function normalizeLocalPost(id: string, data: Record<string, unknown>): NormalizedPost {
  const title = typeof data.title === 'string' ? data.title : '제목 없음';
  const content = typeof data.content === 'string' ? data.content : '';
  const date = toDateString(data.createdAt);
  const category = typeof data.category === 'string' ? data.category : 'local';
  const imageUrl = typeof data.imageUrl === 'string' && data.imageUrl ? data.imageUrl : '';
  const imageUrls = Array.isArray(data.imageUrls)
    ? data.imageUrls.filter((url): url is string => typeof url === 'string' && Boolean(url))
    : imageUrl ? [imageUrl] : [];
  const bodyHtml = content.split(/(\[사진\d+\])/g).map((part) => {
    const marker = part.match(/^\[사진(\d+)\]$/);
    if (marker) {
      const photoUrl = imageUrls[Number(marker[1]) - 1];
      return photoUrl
        ? `<figure><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(`${title} 사진 ${marker[1]}`)}" /></figure>`
        : escapeHtml(part);
    }
    return part.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
      .map((paragraph) => `<p>${formatArticleText(paragraph)}</p>`).join('');
  }).join('');
  const hasPhotoMarkers = /\[사진\d+\]/.test(content);
  const imageHtml = imageUrl && !hasPhotoMarkers
    ? `<figure><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(typeof data.imageAlt === 'string' ? data.imageAlt : title)}" /><figcaption>${escapeHtml(title)}</figcaption></figure>`
    : '';
  return {
    id,
    slug: id,
    title,
    excerpt: content.replace(/\[\/?(?:굵게|큰글)\]/g, '').replace(/\[사진\d+\]/g, '').slice(0, 180),
    content: imageHtml + bodyHtml,
    date,
    formattedDate: new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date)).replace(/\. /g, '.').replace(/\.$/, ''),
    imageUrl: imageUrl || DEFAULT_FALLBACK_IMAGE,
    imageAlt: title,
    authorName: typeof data.authorName === 'string' ? data.authorName : '하모니넷 작성자',
    categoryName: category === 'huss' ? '대학소식' : category === 'opinion' ? '오피니언' : '로컬소식',
    categoryId: null,
    categorySlug: category,
  };
}

export async function fetchPublishedLocalPosts(throwOnError = false): Promise<NormalizedPost[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const postsQuery = query(collection(getDb(), 'localPosts'), where('status', '==', 'published'));
    const snapshot = await getDocs(postsQuery);
    return snapshot.docs
      .map((item) => normalizeLocalPost(`local-${item.id}`, item.data()))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error) {
    console.error('Local posts fetch error:', error);
    if (throwOnError) throw error;
    return [];
  }
}

export async function fetchHiddenExternalPostIds(throwOnError = false): Promise<Set<number>> {
  if (!isFirebaseConfigured) return new Set();
  try {
    const snapshot = await getDocs(collection(getDb(), 'hiddenExternalPosts'));
    return new Set(snapshot.docs.map((item) => Number(item.id)).filter((id) => Number.isInteger(id) && id > 0));
  } catch (error) {
    console.error('Hidden external posts fetch error:', error);
    if (throwOnError) throw error;
    return new Set();
  }
}
