import { collection, getDocs } from 'firebase/firestore';
import { getDb, isFirebaseConfigured } from '@/lib/firebase';
import { normalizePost } from '@/lib/wp';
import { NormalizedPost, WPPost } from '@/types/post';

export type ExternalCategory = 'local' | 'huss' | 'opinion';
export const EXTERNAL_OPINION_CATEGORY_ID = 328;

export async function fetchExternalCategoryOverrides(): Promise<Map<number, ExternalCategory>> {
  if (!isFirebaseConfigured) return new Map();
  const snapshot = await getDocs(collection(getDb(), 'externalPostCategories'));
  const categories = new Map<number, ExternalCategory>();
  snapshot.docs.forEach((item) => {
    const id = Number(item.id);
    const category = item.data().category;
    if (Number.isInteger(id) && id > 0 && (category === 'local' || category === 'huss' || category === 'opinion')) {
      categories.set(id, category);
    }
  });
  return categories;
}

export function normalizeExternalPost(post: WPPost, overrides: Map<number, ExternalCategory>): NormalizedPost {
  const normalized = normalizePost(post);
  const category = overrides.get(post.id);
  if (category === 'opinion') {
    return { ...normalized, categorySlug: 'opinion', categoryName: '오피니언' };
  }
  if (!category) {
    const hasOpinionCategory = (post._embedded?.['wp:term'] || [])
      .flat()
      .some((term) => term.taxonomy === 'category' && (term.slug === 'opinion' || term.name === '오피니언'));
    if (post.categories.includes(EXTERNAL_OPINION_CATEGORY_ID) || hasOpinionCategory) {
      return { ...normalized, categorySlug: 'opinion', categoryName: '오피니언' };
    }
    const categoryId = normalized.categoryId === 25 || normalized.categoryId === 72
      ? normalized.categoryId
      : post.categories.find((id) => id === 25 || id === 72);
    if (categoryId) {
      return {
        ...normalized,
        categoryId,
        categorySlug: categoryId === 72 ? 'huss' : 'local',
        categoryName: categoryId === 72 ? '대학소식' : '로컬소식',
      };
    }
    return normalized;
  }
  return {
    ...normalized,
    categoryId: category === 'huss' ? 72 : 25,
    categorySlug: category,
    categoryName: category === 'huss' ? '대학소식' : '로컬소식',
  };
}
