'use client';

import {useLayoutEffect} from 'react';

export default function PolicyAnchor({sectionIds}: {sectionIds: string[]}) {
  useLayoutEffect(() => {
    // Streaming can reveal the section after the browser's initial fragment scroll.
    // Respect a position already restored by the browser or chosen by the reader.
    if (window.scrollY > 0) return;
    let id: string;
    try { id = decodeURIComponent(window.location.hash.slice(1)); }
    catch { return; }
    if (sectionIds.includes(id)) {
      document.getElementById(id)?.scrollIntoView({block: 'start', behavior: 'instant'});
    }
  }, [sectionIds]);

  return null;
}
