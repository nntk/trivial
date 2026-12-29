import { useEffect, useState } from 'react';
import {
  areCourseDetailsLoaded,
  ensureCourseDetailsLoaded,
  ensureCurriculumLocaleDetailsLoaded,
  ensureCurriculumLocaleLoaded,
  getLoadedCourses
} from '../data/courses';
import { ensureUiLocaleLoaded } from '../i18n';
import type { CourseData, Locale } from '../types';

export function useCourseLoaders() {
  const [courses, setCourses] = useState<CourseData[]>(() => getLoadedCourses());
  const [detailsReady, setDetailsReady] = useState(() => areCourseDetailsLoaded());
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsRetryNonce, setDetailsRetryNonce] = useState<number>(0);

  // Load lazy exercise & counterexample chunks right after first paint (or on retry)
  useEffect(() => {
    if (detailsReady) return;
    let cancelled = false;
    setDetailsError(null);
    const kickOff = () => {
      void ensureCourseDetailsLoaded()
        .then((nextCourses) => {
          if (!cancelled) {
            setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
            setDetailsReady(true);
            setDetailsError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setDetailsError(
              err instanceof Error ? err.message : 'Failed to load course details chunk.'
            );
          }
        });
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (detailsRetryNonce === 0 && typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(kickOff, { timeout: 1200 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const tid = window.setTimeout(kickOff, detailsRetryNonce === 0 ? 120 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
  }, [detailsReady, detailsRetryNonce]);

  const retryDetailsLoad = () => setDetailsRetryNonce((n) => n + 1);

  return {
    courses,
    setCourses,
    detailsReady,
    detailsError,
    retryDetailsLoad
  };
}

export function useLocaleOverlayLoader(
  locale: Locale,
  setCourses: React.Dispatch<React.SetStateAction<CourseData[]>>,
  detailsReady = false
) {
  const [, setUiLocaleVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      ensureUiLocaleLoaded(locale),
      ensureCurriculumLocaleLoaded(locale)
    ]).then(([uiRes, currRes]) => {
      if (cancelled) return;
      if (uiRes.status === 'fulfilled') {
        if (typeof document !== 'undefined') {
          document.documentElement.lang = locale;
        }
        setUiLocaleVersion((v) => v + 1);
      }
      if (currRes.status === 'fulfilled') {
        const nextCourses = currRes.value;
        setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [locale, setCourses]);

  useEffect(() => {
    if (!detailsReady || locale === 'de') return;
    let cancelled = false;
    void ensureCurriculumLocaleDetailsLoaded(locale)
      .then((nextCourses) => {
        if (!cancelled) {
          setCourses((prev) => (prev === nextCourses ? prev : nextCourses));
        }
      })
      .catch(() => {
        // Keep canonical DE details if optional locale details chunk is unavailable offline
      });
    return () => {
      cancelled = true;
    };
  }, [detailsReady, locale, setCourses]);
}
