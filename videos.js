/* SHOP SEY public video page. */
(() => {
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  let videos = [];
  let activeCategory = 'all';

  function videoUrl(item) { return String(item?.videoUrl || item?.url || item?.src || '').trim(); }

  function renderFilters() {
    const host = $('sey-video-filters');
    if (!host) return;
    const categories = [...new Set(videos.map(video => String(video.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    host.innerHTML = `<button type="button" class="${activeCategory === 'all' ? 'active' : ''}" data-video-filter="all">All videos</button>`
      + categories.map(category => `<button type="button" class="${activeCategory === category ? 'active' : ''}" data-video-filter="${safe(category)}">${safe(category)}</button>`).join('');
  }

  function renderCards() {
    const host = $('sey-video-grid');
    if (!host) return;
    const query = String($('sey-video-search')?.value || '').trim().toLowerCase();
    const filtered = videos.filter(video => {
      const text = [video.title, video.description, video.category, video.productName].join(' ').toLowerCase();
      return (activeCategory === 'all' || String(video.category || '') === activeCategory) && (!query || text.includes(query));
    });
    $('sey-video-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'video' : 'videos'}`;
    if (!filtered.length) {
      host.innerHTML = videos.length
        ? '<div class="videos-empty"><h2>No videos found</h2><p>Try another search or choose a different category.</p><button type="button" id="clear-video-search">Clear filters</button></div>'
        : '<div class="videos-empty"><h2>No videos available yet</h2><p>Please check back soon for new product videos.</p><a href="shop.html">Shop all products</a></div>';
      return;
    }
    host.innerHTML = filtered.map(video => {
      const url = videoUrl(video);
      const productHref = video.productId ? `product.html?id=${encodeURIComponent(video.productId)}` : '';
      const cta = productHref
        ? `<a class="videos-product-link" href="${safe(productHref)}">View product <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>`
        : '';
      return `<article class="videos-card">
        <div class="videos-card-media"><video src="${safe(url)}" controls playsinline preload="metadata" aria-label="${safe(video.title || 'SHOP SEY video')}"></video></div>
        <div class="videos-card-copy">
          ${video.category ? `<p class="videos-category">${safe(video.category)}</p>` : ''}
          <h2>${safe(video.title || 'SHOP SEY video')}</h2>
          <p class="videos-description">${safe(video.description || '')}</p>
          ${video.featured ? '<span class="videos-featured">Featured</span>' : ''}
          ${cta}
        </div>
      </article>`;
    }).join('');
  }

  function render() { renderFilters(); renderCards(); }

  async function loadVideos() {
    const host = $('sey-video-grid');
    try {
      const response = await fetch('/.netlify/functions/public-store-videos', { headers: { Accept: 'application/json' } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Videos could not be loaded.');
      videos = (Array.isArray(result.videos) ? result.videos : []).filter(video => video.active === true && videoUrl(video));
      render();
    } catch (error) {
      console.error('[SHOP SEY] Could not load videos:', error);
      $('sey-video-count').textContent = 'Videos are unavailable';
      if (host) host.innerHTML = '<div class="videos-empty"><h2>Videos could not be loaded</h2><p>Please check your connection and try again.</p><button type="button" id="retry-video-load">Try again</button></div>';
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
      $('sey-video-search').value = '';
      activeCategory = 'all';
      render();
    }
    if (event.target.closest('#retry-video-load')) loadVideos();
  });
  loadVideos();
})();
