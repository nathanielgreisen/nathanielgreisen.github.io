import { useEffect, useRef } from 'react';

export function usePageOpening(statistics, course, mode) {
  useEffect(() => { statistics.record(course, mode, { opens: 1 }); }, [statistics, course, mode]);
}

export function useStudyTime(statistics, course, mode, questionId = '', enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    if (questionId) statistics.record(course, mode, { seen: 1 }, questionId);
    return statistics.trackTime(course, mode, questionId);
  }, [statistics, course, mode, questionId, enabled]);
}

export function useReviewViews(statistics, course, mode) {
  const list = useRef(null);
  useEffect(() => {
    if (!statistics || !list.current) return;
    const observer = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        statistics.record(course, mode, { reviewed: 1 }, target.dataset.question);
        observer.unobserve(target);
      }
    }, { threshold: 0.25 });
    for (const item of list.current.children) observer.observe(item);
    return () => observer.disconnect();
  }, [statistics, course, mode]);
  return list;
}
