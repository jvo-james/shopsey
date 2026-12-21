/* SHOP SEY — public shoppable video gallery (The Sey Edit). */
(() => {
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  let videos = [];
  let activeCategory = 'all';

  function videoUrl(item) { return String(item?.videoUrl || item?.url || item?.src || '').trim(); }
  function newestFirst(a, b) {
    const date = value => value?.toMillis?.() || new Date(value || 0).getTime();
    return Number(b.featured === true) - Number(a.featured === true) || Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || date(b.createdAt) - date(a.createdAt);
  }
  function renderFilters() {
    const host = $('sey-video-filters');
    if (!host) return;
    const categories = [...new Set(videos.map(video => String(video.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    host.innerHTML = `<button type="button" class="${activeCategory === 'all' ? 'active' : ''}" data-video-filter="all">All videos <span>${videos.length}</span></button>` + categories.map(category => `<button type="button" class="${activeCategory === category ? 'active' : ''}" data-video-filter="${safe(category)}">${safe(category)}</button>`).join('');
  }
  function renderCards() {
    const host = $('sey-video-grid');
    if (!host) return;
    const query = String($('sey-video-search')?.value || '').trim().toLowerCase();
    const filtered = videos.filter(video => {
      const text = [video.title, video.description, video.category, video.productName].join(' ').toLowerCase();
      return (activeCategory === 'all' || String(video.category || '') === activeCategory) && (!query || text.includes(query));
    });
    $('sey-video-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'video' : 'videos'} in this edit`;
    if (!filtered.length) {
      host.innerHTML = videos.length
        ? '<div class="sey-video-empty"><span class="sey-video-empty-icon"><i class="fa-solid fa-magnifying-glass"></i></span><h3>No clips found just yet.</h3><p>Try another search or choose a different edit above.</p><button type="button" id="clear-video-search">Clear filters</button></div>'
        : '<div class="sey-video-empty"><span class="sey-video-empty-icon"><i class="fa-solid fa-clapperboard"></i></span><h3>Our first edit is getting ready.</h3><p>We are putting together a few SHOP SEY moments. Come back soon for styling inspiration, product close-ups and lovely finds.</p><a href="shop.html">Explore the collection <i class="fa-solid fa-arrow-right"></i></a></div>';
      return;
    }
    host.innerHTML = filtered.map((video, index) => {
      const url = videoUrl(video);
      const productHref = video.productId ? `product.html?id=${encodeURIComponent(video.productId)}` : '';
      const cta = productHref
        ? `<a class="sey-video-shop-link" href="${safe(productHref)}">Shop this piece <i class="fa-solid fa-arrow-up-right-from-square"></i></a>`
        : '<span class="sey-video-no-link">A little SHOP SEY inspiration</span>';
      return `<article class="sey-video-card"><div class="sey-video-card-media"><video src="${safe(url)}" controls playsinline preload="metadata" aria-label="${safe(video.title || 'SHOP SEY video')}"></video><span class="sey-video-index">${String(index + 1).padStart(2, '0')} <i></i> ${safe(video.category || 'THE SEY EDIT')}</span>${video.featured ? '<span class="sey-video-featured-tag"><i class="fa-solid fa-sparkles"></i> EDITOR’S PICK</span>' : ''}</div><div class="sey-video-card-copy"><span class="sey-video-category">${safe(video.category || 'SHOP SEY STORIES')}</span><h3>${safe(video.title || 'A SHOP SEY moment')}</h3><p>${safe(video.description || '')}</p><div class="sey-video-card-bottom">${cta}</div></div></article>`;
    }).join('');
  }
  function render() { renderFilters(); renderCards(); }
  async function loadVideos() {
    const host = $('sey-video-grid');
    try {
      const ready = window.SHOPSEY_FIREBASE_READY;
      if (ready && typeof ready.then === 'function') await ready;
      const firebase = window.SHOPSEY_FIREBASE;
      const firestore = firebase?.firestore;
      const db = firebase?.db;
      if (!db || !firestore?.getDocs || !firestore?.collection || !firestore?.where || !firestore?.query) {
        throw new Error('The video gallery could not connect to the store. Please refresh and try again.');
      }
      const queryRef = firestore.query(firestore.collection(db, 'storeVideos'), firestore.where('active', '==', true));
      const snapshot = await firestore.getDocs(queryRef);
      videos = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(video => videoUrl(video)).sort(newestFirst);
      render();
    } catch (error) {
      console.error('[SHOP SEY] Could not load The Sey Edit:', error);
      $('sey-video-count').textContent = 'The edit is taking a moment';
      if (host) host.innerHTML = '<div class="sey-video-empty"><span class="sey-video-empty-icon"><i class="fa-solid fa-circle-exclamation"></i></span><h3>We could not load the videos.</h3><p>Please check your connection and refresh the page.</p><button type="button" id="retry-video-load">Try again</button></div>';
    }
  }

  $('sey-video-filters')?.addEventListener('click', event => {
    const button = event.target.closest('[data-video-filter]');
    if (!button) return;
    activeCategory = button.dataset.videoFilter || 'all';
    render();
  });
  $('sey-video-search')?.addEventListener('input', renderCards);
  $('sey-video-grid')?.addEventListener('click', event => {
    if (event.target.closest('#clear-video-search')) {
      $('sey-video-search').value = ''; activeCategory = 'all'; render();
    }
    if (event.target.closest('#retry-video-load')) loadVideos();
  });
  loadVideos();
})();
