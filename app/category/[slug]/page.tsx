'use client';

import { useEffect, useState, use } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { WPPost, NormalizedPost } from '@/types/post';
import { fetchHiddenExternalPostIds, fetchPublishedLocalPosts } from '@/lib/localPosts';
import { EXTERNAL_OPINION_CATEGORY_ID, fetchExternalCategoryOverrides, normalizeExternalPost } from '@/lib/externalPosts';
import { SectionFooter, SectionHeader } from '@/components/SectionShell';

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

const CATEGORY_NAMES: Record<string, string> = {
  huss: '대학소식',
  local: '로컬 소식',
  opinion: '오피니언',
};

const CATEGORY_ENGLISH: Record<string, string> = {
  huss: 'HUSS CAMPUS NEWS',
  local: 'LOCAL & COMMUNITY',
  opinion: 'COLUMNS & PERSPECTIVES',
};

const CATEGORY_IDS: Record<string, number> = { huss: 72, local: 25 };
const WP_POSTS_URL = 'https://huss.harmonynet.kr/wp-json/wp/v2/posts';

export default function CategoryPage({ params }: CategoryPageProps) {
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;
  const categoryTitle = CATEGORY_NAMES[slug] || '뉴스 카테고리';

  const [posts, setPosts] = useState<NormalizedPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [visibleListCount, setVisibleListCount] = useState(10);

  useEffect(() => {
    let isMounted = true;
    async function loadCategoryPosts() {
      setLoading(true);
      setError('');
      setPosts([]);
      setVisibleListCount(10);
      const categoryId = slug === 'opinion' ? EXTERNAL_OPINION_CATEGORY_ID : CATEGORY_IDS[slug];
      const fields = '_embed=author,wp:featuredmedia,wp:term&_fields=id,date,slug,title,excerpt,content,categories,featured_media,_embedded';
      async function fetchPosts(query: string): Promise<WPPost[]> {
        const response = await fetch(`${WP_POSTS_URL}?${fields}&${query}`, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`Status ${response.status}`);
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid posts response');
        return data as WPPost[];
      }
      const localPromise = fetchPublishedLocalPosts(true).then((posts) => {
        const local = posts.filter((post) => post.categorySlug === slug);
        if (isMounted && local.length > 0) { setPosts(local); setLoading(false); }
        return local;
      });
      const nativePromise = fetchPosts(`${categoryId ? `categories=${categoryId}&` : ''}per_page=100`);
      const hiddenPromise = fetchHiddenExternalPostIds(true);
      const overridesPromise = fetchExternalCategoryOverrides();
      const [localResult, nativeResult, hiddenResult, overridesResult] = await Promise.allSettled([
        localPromise, nativePromise, hiddenPromise, overridesPromise,
      ] as const);
      if (!isMounted) return;
      const local = localResult.status === 'fulfilled' ? localResult.value : [];
      if (overridesResult.status === 'rejected' || hiddenResult.status === 'rejected') {
        setError('가져온 기사 설정을 불러오지 못했습니다. 다시 시도해 주세요.');
        setLoading(false);
        return;
      }
      const overrides = overridesResult.value;
      const hiddenIds = hiddenResult.value;
      const native = nativeResult.status === 'fulfilled' ? nativeResult.value : [];
      function showPosts(externalPosts: WPPost[]) {
        if (!isMounted) return;
        const unique = new Map(externalPosts.map((post) => [post.id, post]));
        const external = [...unique.values()]
          .filter((post) => !hiddenIds.has(post.id))
          .map((post) => normalizeExternalPost(post, overrides))
          .filter((post) => post.categorySlug === slug);
        setPosts([...external, ...local].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
        setLoading(false);
      }
      showPosts(native);
      if (nativeResult.status === 'rejected' || localResult.status === 'rejected') setError('일부 기사를 불러오지 못했습니다. 다시 시도해 주세요.');
      const nativeIds = new Set(native.map((post) => post.id));
      const movedIds = [...overrides].filter(([id, category]) => category === slug && !nativeIds.has(id)).map(([id]) => id);
      const movedResults = await Promise.allSettled(Array.from({ length: Math.ceil(movedIds.length / 50) }, (_, index) => {
        const ids = movedIds.slice(index * 50, index * 50 + 50);
        return fetchPosts(`include=${ids.join(',')}&per_page=50`);
      }));
      if (!isMounted) return;
      showPosts([...native, ...movedResults.flatMap((result) => result.status === 'fulfilled' ? result.value : [])]);
      if (movedResults.some((result) => result.status === 'rejected')) setError('일부 기사를 불러오지 못했습니다. 다시 시도해 주세요.');
    }

    loadCategoryPosts();
    return () => {
      isMounted = false;
    };
  }, [slug, attempt]);

  const featuredPost = posts[0];
  const leadSidePosts = posts.slice(1, 3);
  const listPosts = posts.slice(3);

  return (
    <div className="min-h-screen bg-[#f4f4f1] text-[#171817] antialiased">
      <SectionHeader />
      <main className="subpage-shell py-8 sm:py-12">
        <div className="section-title-row">
          <div>
            <p className="section-kicker">{CATEGORY_ENGLISH[slug] || 'HARMONYNET NEWS'}</p>
            <h1>{categoryTitle}</h1>
          </div>
          <p>지역의 오늘을 기록하고<br className="hidden sm:block" /> 내일의 변화를 읽습니다.</p>
        </div>
        {error && <div role="alert" className="mb-6 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error} <button type="button" onClick={() => setAttempt((value) => value + 1)} className="font-bold underline">다시 시도</button></div>}
        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 animate-pulse">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-64 rounded bg-neutral-200 dark:bg-neutral-800"></div>
            ))}
          </div>
        ) : (
          <>
            {slug === 'opinion' ? (
              <section className="opinion-archive">
                <div className="border-b-2 border-neutral-900 pb-5">
                  <p className="text-sm font-semibold leading-7 text-neutral-600">지역과 대학의 오늘을 바라보는 다양한 시선</p>
                  <p className="mt-1 text-xs tracking-wide text-neutral-500">칼럼 · 논평 · 기획 · 제안</p>
                </div>
                {posts.length === 0 ? (
                  <div className="py-20 text-center">
                    <p className="font-serif text-2xl font-bold">아직 등록된 오피니언이 없습니다.</p>
                    <p className="mt-3 text-sm text-neutral-500">하모니넷의 새로운 생각을 기다리고 있습니다.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-300">
                    {posts.slice(0, visibleListCount).map((post, index) => (
                      <article key={post.id} className="group py-7 sm:py-9">
                        <Link href={`/posts/${post.id}`} className="grid gap-4 sm:grid-cols-[72px_minmax(0,1fr)_150px] sm:items-start sm:gap-7">
                          <span className="font-serif text-3xl font-bold text-red-700/80">{String(index + 1).padStart(2, '0')}</span>
                          <div>
                            <span className="text-[10px] font-bold tracking-[0.18em] text-red-700">OPINION</span>
                            <h2 className="mt-2 font-serif text-2xl font-extrabold leading-tight tracking-[-.035em] transition group-hover:text-red-700 sm:text-3xl">{post.title}</h2>
                            <p className="mt-3 line-clamp-2 max-w-2xl text-sm leading-7 text-neutral-600">{post.excerpt}</p>
                          </div>
                          <div className="text-xs text-neutral-500 sm:pt-1 sm:text-right"><p>{post.authorName}</p><time className="mt-2 block">{post.formattedDate}</time></div>
                        </Link>
                      </article>
                    ))}
                  </div>
                )}
                {visibleListCount < posts.length && (
                  <div className="home-report-more mt-6"><button type="button" onClick={() => setVisibleListCount((count) => count + 10)}>더 많은 오피니언 보기 <span>+{Math.min(10, posts.length - visibleListCount)}</span></button></div>
                )}
              </section>
            ) : <section className="category-lead-grid">
              {featuredPost && (
                <article className="category-lead group">
                  <Link href={`/posts/${featuredPost.id}`}>
                    <div className="category-lead-image">
                      <Image
                        src={featuredPost.imageUrl}
                        alt={featuredPost.imageAlt}
                        fill
                        priority
                        unoptimized={featuredPost.imageUrl.startsWith('data:')}
                        className="object-cover transition duration-500 group-hover:scale-[1.02]"
                      />
                    </div>
                    <span className="article-label">TOP STORY · {categoryTitle}</span>
                    <h2>{featuredPost.title}</h2>
                    <p>{featuredPost.excerpt}</p>
                    <time>{featuredPost.formattedDate}</time>
                  </Link>
                </article>
              )}
              <div className="category-lead-side">
                {leadSidePosts.map((post) => (
                  <article key={post.id} className="category-side-story group">
                    <Link href={`/posts/${post.id}`}>
                      <div className="relative aspect-[16/9] overflow-hidden bg-neutral-200">
                        <Image src={post.imageUrl} alt={post.imageAlt} fill unoptimized={post.imageUrl.startsWith('data:')} className="object-cover transition duration-500 group-hover:scale-[1.03]" />
                      </div>
                      <span className="article-label">{categoryTitle}</span>
                      <h3>{post.title}</h3>
                      <p>{post.excerpt}</p>
                    </Link>
                  </article>
                ))}
              </div>
            </section>}
            <section className="latest-section">
              <div className="latest-heading"><h2>최신 기사</h2></div>
              <div className="article-list">
                {listPosts.slice(0, visibleListCount).map((post) => (
                  <article key={post.id} className="article-row group">
                    <Link href={`/posts/${post.id}`} className="article-row-link">
                      <div className="article-row-image">
                        <Image
                          src={post.imageUrl}
                          alt={post.imageAlt}
                          fill
                          unoptimized={post.imageUrl.startsWith('data:')}
                          className="object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="article-row-copy">
                        <span className="article-label">{post.categoryName}</span>
                        <h3>{post.title}</h3>
                        <p>{post.excerpt}</p>
                        <time>{post.formattedDate} · {post.authorName}</time>
                      </div>
                    </Link>
                  </article>
                ))}
              </div>
              {visibleListCount < listPosts.length && (
                <div className="home-report-more mt-6">
                  <button type="button" onClick={() => setVisibleListCount((count) => count + 5)}>
                    기사 더보기 <span>+{Math.min(5, listPosts.length - visibleListCount)}</span>
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      <SectionFooter />
    </div>
  );
}
