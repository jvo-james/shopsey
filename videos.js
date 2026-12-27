/* SHOP SEY public videos. Product and video details open together in a modal. */
(() => {
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  let videos = [];
  let activeCategory = 'all';
  let activeVideo = null;
  const videoUrl = item => String(item?.videoUrl || item?.url || item?.src || '').trim();
  const productFor = item => item?.productId ? window.SHOPSEY?.getProduct?.(item.productId) : null;
  const productHref = item => item?.productId ? `product.html?id=${encodeURIComponent(item.productId)}` : 'shop.html';

  function renderFilters() {
    const host = $('sey-video-filters');
    if (!host) return;
    const categories = [...new Set(videos.map(video => String(video.category || '').trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b));
    host.innerHTML = `<button type="button" class="${activeCategory === 'all' ? 'active' : ''}" data-video-filter="all">All videos</button>` + categories.map(category => `<button type="button" class="${activeCategory === category ? 'active' : ''}" data-video-filter="${safe(category)}">${safe(category)}</button>`).join('');
  }
  function openVideo(item) {
    activeVideo = item;
    const product = productFor(item);
    const productName = product?.name || item.productName || item.title || 'SHOP SEY product';
    const productDescription = product?.shortDescription || product?.description || item.productDescription || '';
    const price = product?.price != null && window.SHOPSEY?.money ? window.SHOPSEY.money(product.price) : '';
    const modal = $('sey-video-modal');
    if (!modal) return;
    modal.innerHTML = `<div class="sey-video-dialog" role="dialog" aria-modal="true" aria-labelledby="sey-video-modal-title">
      <button class="sey-video-close" type="button" aria-label="Close video">&times;</button>
      <div class="sey-video-player"><video src="${safe(videoUrl(item))}" controls playsinline autoplay preload="metadata" aria-label="${safe(item.title || productName)}"></video></div>
      <div class="sey-video-details">
        ${item.category ? `<p class="sey-video-category">${safe(item.category)}</p>` : ''}
        <h2 id="sey-video-modal-title">${safe(item.title || productName)}</h2>
        ${item.description ? `<p class="sey-video-description">${safe(item.description)}</p>` : ''}
        <div class="sey-video-product"><div><span>Product</span><strong>${safe(productName)}</strong>${price ? `<small>${safe(price)}</small>` : ''}${productDescription ? `<p>${safe(productDescription)}</p>` : ''}</div><a class="sey-video-buy" href="${safe(productHref(item))}">Buy now</a></div>
      </div>
    </div>`;
    modal.hidden = false;
    document.body.classList.add('sey-video-modal-open');
    modal.querySelector('.sey-video-close')?.focus();
    modal.querySelector('video')?.play?.().catch(() => {});
  }
  function closeVideo() {
    const modal = $('sey-video-modal');
    if (!modal) return;
    modal.querySelector('video')?.pause?.();
    modal.hidden = true;
    modal.innerHTML = '';
    document.body.classList.remove('sey-video-modal-open');
    activeVideo = null;
  }
  function renderCards() {
    const host = $('sey-video-grid');
    if (!host) return;
    const query = String($('sey-video-search')?.value || '').trim().toLowerCase();
    const filtered = videos.filter(video => {
      const product = productFor(video);
      const text = [video.title, video.description, video.category, video.productName, product?.name].join(' ').toLowerCase();
      return (activeCategory === 'all' || String(video.category || '') === activeCategory) && (!query || text.includes(query));
    });
    $('sey-video-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'video' : 'videos'}`;
    if (!filtered.length) {
      host.innerHTML = videos.length ? '<div class="videos-empty"><h2>No videos found</h2><p>Try another search or choose a different category.</p><button type="button" id="clear-video-search">Clear filters</button></div>' : '<div class="videos-empty"><h2>No videos available yet</h2><p>New product videos will appear here.</p><a href="shop.html">Shop all products</a></div>';
      return;
    }
    host.innerHTML = filtered.map((video, index) => {
      const product = productFor(video);
      const name = product?.name || video.productName || video.title || 'SHOP SEY product';
      const poster = video.thumbnailUrl || video.poster || video.thumbnail || '';
      return `<article class="videos-card" data-video-card="${index}" tabindex="0" role="button" aria-label="Watch video for ${safe(name)}">
        <div class="videos-card-media"><video src="${safe(videoUrl(video))}" ${poster ? `poster="${safe(poster)}"` : ''} muted playsinline preload="metadata" tabindex="-1" aria-hidden="true"></video><span class="videos-card-shade" aria-hidden="true"></span>${video.category ? `<span class="videos-card-category">${safe(video.category)}</span>` : ''}<span class="videos-card-play" aria-hidden="true"><i class="fa-solid fa-play"></i></span><span class="videos-card-watch">WATCH VIDEO</span></div>
        <div class="videos-card-copy"><h2>${safe(name)}</h2><span class="videos-card-open">View details <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></span></div>
      </article>`;
    }).join('');
    host.querySelectorAll('.videos-card').forEach((card, index) => { card._videoRecord = filtered[index]; });
  }
  function render() { renderFilters(); renderCards(); }
  async function loadVideos() {
    const host = $('sey-video-grid');
    try {
      const response = await fetch('/.netlify/functions/public-store-videos', {headers:{Accept:'application/json'}});
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Videos could not be loaded.');
      videos = (Array.isArray(result.videos) ? result.videos : []).filter(video => video.active === true && videoUrl(video));
      render();
    } catch (error) {
      console.error('[SHOP SEY] Could not load videos:', error);
      $('sey-video-count').textContent = 'Videos unavailable';
      if (host) host.innerHTML = '<div class="videos-empty"><h2>Videos could not be loaded</h2><p>Please check your connection and try again.</p><button type="button" id="retry-video-load">Try again</button></div>';
    }
  }
  $('sey-video-filters')?.addEventListener('click', event => {
    const button = event.target.closest('[data-video-filter]');
    if (!button) return;
    activeCategory = button.dataset.videoFilter || 'all'; render();
  });
  $('sey-video-search')?.addEventListener('input', renderCards);
  $('sey-video-grid')?.addEventListener('click', event => {
    if (event.target.closest('#clear-video-search')) { $('sey-video-search').value = ''; activeCategory = 'all'; render(); return; }
    if (event.target.closest('#retry-video-load')) { loadVideos(); return; }
    const card = event.target.closest('.videos-card');
    if (card?._videoRecord) openVideo(card._videoRecord);
  });
  $('sey-video-grid')?.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.videos-card')) { event.preventDefault(); if (event.target._videoRecord) openVideo(event.target._videoRecord); }
  });
  $('sey-video-modal')?.addEventListener('click', event => {
    if (event.target.id === 'sey-video-modal' || event.target.closest('.sey-video-close')) closeVideo();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('sey-video-modal')?.hidden) closeVideo(); });
  loadVideos();
})();
